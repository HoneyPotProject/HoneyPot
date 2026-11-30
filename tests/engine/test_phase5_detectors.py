from engine.collectors.request_collector import RequestCollector
from engine.detectors.command_injection import CommandInjectionDetector
from engine.detectors.path_traversal import PathTraversalDetector
from engine.detectors.sql_injection import SQLInjectionDetector
from engine.detectors.suspicious_request import SuspiciousRequestDetector
from engine.detectors.xss import XSSDetector


def _ctx(raw: bytes):
    return RequestCollector().collect(raw, "127.0.0.1", 4444)


def test_sql_injection_detects_union_select():
    ctx = _ctx(b"GET /x?q=1'+UNION+SELECT+1 HTTP/1.1\r\nHost: h\r\n\r\n")
    results = SQLInjectionDetector().analyze(ctx)
    assert results
    assert results[0].category.value == "sql_injection"


def test_sql_injection_skips_normal_text():
    ctx = _ctx(b"GET /shop?q=select+a+laptop HTTP/1.1\r\nHost: h\r\n\r\n")
    assert SQLInjectionDetector().analyze(ctx) == []


def test_xss_detects_script_tag():
    ctx = _ctx(b"GET /x?q=%3Cscript%3Ealert(1)%3C/script%3E HTTP/1.1\r\nHost: h\r\n\r\n")
    assert XSSDetector().analyze(ctx)


def test_path_traversal():
    ctx = _ctx(b"GET /static/../../../etc/passwd HTTP/1.1\r\nHost: h\r\n\r\n")
    assert PathTraversalDetector().analyze(ctx)


def test_command_injection():
    ctx = _ctx(b"GET /run?cmd=%3Bid HTTP/1.1\r\nHost: h\r\n\r\n")
    assert CommandInjectionDetector().analyze(ctx)


def test_suspicious_trace_and_missing_host():
    ctx = _ctx(b"TRACE / HTTP/1.1\r\n\r\n")
    results = SuspiciousRequestDetector().analyze(ctx)
    reasons = " ".join(item.reason.lower() for item in results)
    assert "host" in reasons or "trace" in reasons or "method" in reasons
