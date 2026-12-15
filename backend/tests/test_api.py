"""HTTP-level tests for pack delivery, assessment, and problem responses."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_regions_contains_illustrative_packs() -> None:
    response = client.get("/v1/regions")
    assert response.status_code == 200
    codes = {item["region"] for item in response.json()["regions"]}
    assert {"KE", "DE"}.issubset(codes)


def test_pack_etag_and_cache_headers() -> None:
    first = client.get("/v1/regions/KE/pack")
    assert first.status_code == 200
    assert first.headers["cache-control"].startswith("public")
    second = client.get("/v1/regions/KE/pack", headers={"If-None-Match": first.headers["etag"]})
    assert second.status_code == 304


def test_assessment_uses_python_reference_engine() -> None:
    response = client.post("/v1/assess", json={
        "region": "KE",
        "request": {
            "class_id": "smartphone", "confidence_bp": 9000,
            "swollen_battery_bp": None, "condition": "Dead", "location": None,
        },
    })
    assert response.status_code == 200
    assert response.json()["disposition"] == "HarvestParts"


def test_invalid_region_uses_problem_details() -> None:
    response = client.get("/v1/regions/XX/pack")
    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/problem+json")
    assert response.json()["detail"] == "region_not_found"


def test_invalid_request_shape_is_problem_details() -> None:
    response = client.post("/v1/assess", json={"region": "KE", "request": {"class_id": ""}})
    assert response.status_code == 422
    assert response.json()["detail"] == "request_validation_failed"


def test_assessment_rejects_strict_invalid_request() -> None:
    response = client.post("/v1/assess", json={
        "region": "KE",
        "request": {
            "class_id": "smartphone", "confidence_bp": 10001,
            "swollen_battery_bp": None, "condition": "Dead", "location": None,
        },
    })
    assert response.status_code == 422
    assert response.headers["content-type"].startswith("application/problem+json")


def test_pack_schema_validation_failure(tmp_path) -> None:
    import json

    import pytest

    from app.packs import PackStore
    from fundi_engine import FundiError

    schema = __import__("pathlib").Path(__file__).resolve().parents[2] / "schemas" / "region_pack.schema.json"
    (tmp_path / "ZZ.json").write_text(json.dumps({"region": "ZZ", "prices": "invalid"}), encoding="utf-8")
    store = PackStore(tmp_path, schema)
    with pytest.raises(FundiError, match="pack_schema_invalid"):
        store.load("ZZ")
