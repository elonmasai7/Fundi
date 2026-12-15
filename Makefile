.PHONY: check schema python rust frontend parity custody-parity wasm ml-sanity format clean

check: schema python rust wasm frontend parity custody-parity ml-sanity

schema:
	python scripts/validate_packs.py

python:
	PYTHONPATH=engine_py:backend python -m ruff check engine_py backend scripts ml
	PYTHONPATH=engine_py:backend python -m mypy --strict engine_py/fundi_engine backend/app scripts/validate_packs.py scripts/check_parity.py
	PYTHONPATH=engine_py:backend python -m pytest -q engine_py/tests backend/tests

rust:
	cargo fmt --manifest-path engine-rs/Cargo.toml -- --check
	cargo clippy --manifest-path engine-rs/Cargo.toml --all-targets -- -D warnings
	cargo test --manifest-path engine-rs/Cargo.toml
	cargo build --manifest-path engine-rs/Cargo.toml --release

frontend:
	cd app && npm run lint && npm run typecheck && npm run test -- --run && npm run build

parity:
	python scripts/check_parity.py
	cargo test --manifest-path engine-rs/Cargo.toml --test parity

wasm:
	wasm-pack build engine-rs --target web --out-dir ../app/src/wasm --out-name salvage_engine --release
	mkdir -p app/public/wasm
	cp app/src/wasm/salvage_engine_bg.wasm app/public/wasm/salvage_engine_bg.wasm

custody-parity:
	PYTHONPATH=engine_py python scripts/gen_custody_vectors.py
	git diff --exit-code -- fixtures/custody.json
	PYTHONPATH=engine_py python -m pytest -q engine_py/tests/test_custody.py engine_py/tests/test_custody_properties.py
	cargo test --manifest-path engine-rs/Cargo.toml --test custody_parity --test custody_negative --test custody_tamper --test custody_properties

ml-sanity:
	python -m compileall -q ml

format:
	cargo fmt --manifest-path engine-rs/Cargo.toml
	python -m ruff check --fix engine_py backend scripts ml
	cd app && npm run lint -- --fix

clean:
	rm -rf app/dist app/node_modules engine-rs/target engine_py/.pytest_cache backend/.pytest_cache .mypy_cache .ruff_cache
