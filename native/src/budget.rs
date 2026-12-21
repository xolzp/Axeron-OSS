use napi_derive::napi;
use std::collections::HashMap;

#[derive(Default)]
#[napi]
pub struct TabBudget {
    owners: HashMap<u32, u32>,
    sizes: HashMap<u32, u32>,
    since: HashMap<u32, f64>,
}

#[napi]
impl TabBudget {
    #[napi(constructor)]
    pub fn new() -> Self {
        Self::default()
    }

    #[napi]
    pub fn mb(&self, id: u32) -> Option<u32> {
        self.sizes.get(&id).copied()
    }

    // Rows are [webContents id, process id, rounded MiB, eligible].
    // Zero denotes a shared process or no victim. Keep allocations across ticks.
    #[napi]
    pub fn sample(&mut self, rows: Vec<u32>, dock: u32, limit: u32, now: f64) -> u32 {
        self.owners.clear();
        self.sizes.clear();
        for r in rows.chunks_exact(4) {
            if r[1] != 0 && r[1] != dock {
                self.owners
                    .entry(r[1])
                    .and_modify(|id| *id = 0)
                    .or_insert(r[0]);
            }
        }
        let mut victim = 0;
        for r in rows.chunks_exact(4) {
            let id = r[0];
            if id == 0 || self.owners.get(&r[1]) != Some(&id) {
                continue;
            }
            self.sizes.insert(id, r[2]);
            if limit == 0 || r[2] <= limit || r[3] == 0 {
                self.since.remove(&id);
                continue;
            }
            let start = *self.since.entry(id).or_insert(now);
            if victim == 0 && now - start >= 5000.0 {
                victim = id;
            }
        }
        self.since
            .retain(|id, _| *id != victim && self.sizes.contains_key(id));
        victim
    }
}
