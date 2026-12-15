//! Criterion benchmark for the pure native assessment path.

use criterion::{black_box, criterion_group, criterion_main, Criterion};
use salvage_engine::types::{AssessRequest, ConfidenceBp, Condition, RegionPack};

const KE_PACK: &str = include_str!("../../regions/KE.json");

fn assess_benchmark(criterion: &mut Criterion) {
    let pack: RegionPack = serde_json::from_str(KE_PACK).expect("valid benchmark pack");
    let request = AssessRequest {
        class_id: "smartphone".to_owned(),
        confidence_bp: ConfidenceBp(9_200),
        swollen_battery_bp: None,
        condition: Condition::Dead,
        location: None,
    };
    criterion.bench_function("assess_smartphone_dead", |bench| {
        bench.iter(|| salvage_engine::rules::assess(black_box(&request), black_box(&pack)))
    });
}

criterion_group!(benches, assess_benchmark);
criterion_main!(benches);
