use napi::{Error, Result};
use napi_derive::napi;
use rusqlite::{params, Connection};
use serde_json::Value;
use std::time::Duration;

fn err(e: impl std::fmt::Display) -> Error {
    Error::from_reason(e.to_string())
}

fn parse(kind: &str, json: &str) -> Result<Vec<Value>> {
    let rows: Vec<Value> = serde_json::from_str(json).map_err(err)?;
    let valid = rows.iter().all(|row| match kind {
        "bookmarks" => row.is_string(),
        "history" => row["url"].is_string() && row["title"].is_string() && row["time"].is_number(),
        "downloads" => {
            row["private"] == false
                && row["id"].is_string()
                && row["path"].is_string()
                && row["name"].is_string()
        }
        _ => false,
    });
    if !valid {
        return Err(err("Invalid collection"));
    }
    Ok(rows)
}

#[napi]
pub struct LibraryDb {
    db: Connection,
}

#[napi]
impl LibraryDb {
    #[napi(constructor)]
    pub fn new(path: String) -> Result<Self> {
        let db = Connection::open(path).map_err(err)?;
        db.busy_timeout(Duration::from_millis(500)).map_err(err)?;
        db.execute_batch("PRAGMA secure_delete=ON;
          CREATE TABLE IF NOT EXISTS collections(kind TEXT PRIMARY KEY);
          CREATE TABLE IF NOT EXISTS entries(kind TEXT NOT NULL, position INTEGER NOT NULL, entry TEXT NOT NULL,
          PRIMARY KEY(kind,position)) WITHOUT ROWID;").map_err(err)?;
        Ok(Self { db })
    }
    // None indicates a missing collection, so the caller can import legacy data.
    // A present but empty collection returns the JSON literal null.
    #[napi]
    pub fn latest_visit(&self) -> Result<Option<String>> {
        use rusqlite::OptionalExtension;
        self.db.query_row(
            "SELECT COALESCE((SELECT entry FROM entries WHERE kind='history' ORDER BY position DESC LIMIT 1),'null') FROM collections WHERE kind='history'",
            [], |row| row.get(0)
        ).optional().map_err(err)
    }

    #[napi]
    pub fn read(&self, kind: String) -> Result<Option<String>> {
        if !self
            .db
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM collections WHERE kind=?1)",
                [&kind],
                |r| r.get::<_, bool>(0),
            )
            .map_err(err)?
        {
            return Ok(None);
        }
        let mut stmt = self
            .db
            .prepare_cached("SELECT entry FROM entries WHERE kind=?1 ORDER BY position DESC")
            .map_err(err)?;
        let mut data = String::from("[");
        let mut rows = stmt.query([kind]).map_err(err)?;
        while let Some(row) = rows.next().map_err(err)? {
            if data.len() > 1 {
                data.push(',')
            }
            let text = row.get_ref(0).map_err(err)?.as_str().map_err(err)?;
            data.push_str(text);
        }
        data.push(']');
        Ok(Some(data))
    }
    #[napi]
    pub fn replace(&mut self, kind: String, json: String) -> Result<()> {
        let values = parse(&kind, &json)?;
        let tx = self.db.transaction().map_err(err)?;
        tx.execute("INSERT OR IGNORE INTO collections VALUES (?1)", [&kind])
            .map_err(err)?;
        tx.execute("DELETE FROM entries WHERE kind=?1", [&kind])
            .map_err(err)?;
        {
            let mut insert = tx
                .prepare_cached("INSERT INTO entries VALUES (?1,?2,?3)")
                .map_err(err)?;
            for (pos, value) in values.iter().rev().enumerate() {
                insert
                    .execute(params![kind, pos as i64, value.to_string()])
                    .map_err(err)?;
            }
        }
        tx.commit().map_err(err)
    }
    // Events arrive oldest first. Repeated title updates replace the last visit.
    #[napi]
    pub fn append_visits(&mut self, json: String) -> Result<()> {
        let values = parse("history", &json)?;
        let tx = self.db.transaction().map_err(err)?;
        tx.execute("INSERT OR IGNORE INTO collections VALUES ('history')", [])
            .map_err(err)?;
        let mut pos: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(position),-1) FROM entries WHERE kind='history'",
                [],
                |r| r.get(0),
            )
            .map_err(err)?;
        let mut last = if pos >= 0 {
            let row: String = tx
                .query_row(
                    "SELECT entry FROM entries WHERE kind='history' AND position=?1",
                    [pos],
                    |r| r.get(0),
                )
                .map_err(err)?;
            serde_json::from_str::<Value>(&row).map_err(err)?["url"].clone()
        } else {
            Value::Null
        };
        for value in values {
            if value["url"] != last {
                pos += 1
            }
            last = value["url"].clone();
            tx.execute(
                "INSERT OR REPLACE INTO entries VALUES ('history',?1,?2)",
                params![pos, value.to_string()],
            )
            .map_err(err)?;
        }
        tx.execute(
            "DELETE FROM entries WHERE kind='history' AND position<=?1",
            [pos - 1000],
        )
        .map_err(err)?;
        tx.commit().map_err(err)
    }
}
