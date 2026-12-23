use napi_derive::napi;
use std::collections::HashMap;

#[derive(Default)]
#[napi]
pub struct TabBudget {
    processes: HashMap<u32, f64>,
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

    // Electron reports KiB. Keep fractional MiB for global victim ranking.
    #[napi]
    pub fn measure(&mut self, pairs: Vec<f64>) -> f64 {
        self.processes.clear();
        let mut total = 0.0;
        for pair in pairs.chunks_exact(2) {
            let size = pair[1] / 1024.0;
            *self.processes.entry(pair[0] as u32).or_default() += size;
            total += size;
        }
        total.round()
    }

    #[napi]
    pub fn process_mb(&self, pid: u32) -> Option<f64> {
        self.processes.get(&pid).copied()
    }

    #[napi]
    pub fn heaviest(&self, pids: Vec<u32>, last: Vec<f64>) -> i32 {
        let sizes = pids
            .into_iter()
            .map(|p| self.process_mb(p).unwrap_or_default())
            .collect();
        crate::policy::victim(sizes, last)
    }

    // Single pass over [tab id, pid, last active ms]. A shared renderer
    // cannot be reclaimed by unloading one tab, so skip ambiguous owners.
    #[napi]
    pub fn reclaim_target(&self, rows: Vec<f64>) -> u32 {
        let mut best: Option<(u32, f64, f64)> = None;
        for row in rows.chunks_exact(3) {
            let pid = row[1] as u32;
            if self.owners.get(&pid).copied().unwrap_or(0) == 0 {
                continue;
            }
            let Some(size) = self.process_mb(pid) else { continue };
            if best.is_none_or(|(_, mb, last)| size > mb || (size == mb && row[2] < last)) {
                best = Some((row[0] as u32, size, row[2]));
            }
        }
        best.map_or(0, |(id, _, _)| id)
    }

    // Convert Electron's flat process snapshot into totals and sorted
    // [pid, MiB, CPU %] rows. Deduplicate by PID before summing.
    #[napi]
    pub fn task_report(&self, samples: Vec<f64>) -> Vec<f64> {
        let mut processes = HashMap::new();
        for row in samples.chunks_exact(3) {
            let pid = row[0] as u32;
            if pid > 0 {
                processes.insert(pid, (row[1] / 1024.0, row[2]));
            }
        }
        let mut rows: Vec<_> = processes.into_iter().collect();
        rows.sort_unstable_by(|(a, (x, _)), (b, (y, _))| y.total_cmp(x).then(a.cmp(b)));
        let mut report = vec![0.0, 0.0];
        for (pid, (mb, cpu)) in rows {
            report[0] += mb;
            report[1] += cpu;
            report.extend([pid as f64, mb.round(), cpu]);
        }
        report[0] = report[0].round();
        report
    }

    // Resolve the last process snapshot in a single JS/native call per tick.
    #[napi]
    pub fn sample_measured(&mut self, mut rows: Vec<u32>, dock: u32, limit: u32, now: f64) -> u32 {
        for row in rows.chunks_exact_mut(4) {
            match self.process_mb(row[1]) {
                Some(size) => row[2] = size.round() as u32,
                None => row[1] = 0,
            }
        }
        self.sample(rows, dock, limit, now)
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
