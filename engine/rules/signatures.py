"""Signature lists, grouped by category. Tune rules here, not inside detectors."""

from dataclasses import dataclass
from typing import Literal
import re
from engine.core.detection import Severity

#   - UNION\s+(ALL\s+)?SELECT
#   - OR\s+['"]?\d+['"]?\s*=\s*['"]?\d+
#   - ;\s*(DROP|DELETE|INSERT|UPDATE|ALTER)\s+
#   - --\s*$  or  /\*.*\*/
#   - '\s*OR\s+'
#   - SLEEP\(\d+\)  |  BENCHMARK\(
#   - WAITFOR\s+DELAY
#   - LOAD_FILE  |  INTO\s+(OUT|DUMP)FILE
@dataclass(frozen=True)
class PathRule:
    pattern: str  # lowercase, starts with "/"
    match: Literal["exact", "prefix"]  # a Literal type allows only these two strings
    severity: Severity
    confidence: float
    description: str


# Starting values. They are tunable guesses, not verified facts.
# "prefix" is segment-aware: "/admin" matches "/admin" and "/admin/x" but NOT "/administrator-guide".
PATH_RULES: tuple[PathRule, ...] = (
    PathRule("/.env", "exact", Severity.HIGH, 0.9, "environment file"),
    PathRule("/.git", "prefix", Severity.HIGH, 0.9, "git repository data"),
    PathRule("/backup.zip", "exact", Severity.MEDIUM, 0.8, "backup archive"),
    PathRule("/phpmyadmin", "prefix", Severity.MEDIUM, 0.6, "database admin panel"),
    PathRule("/admin", "prefix", Severity.LOW, 0.5, "admin page"),
    PathRule("/wp-admin", "prefix", Severity.LOW, 0.5, "WordPress admin"),
    PathRule("/wp-login.php", "exact", Severity.LOW, 0.5, "WordPress login"),
    PathRule("/.aws", "prefix", Severity.CRITICAL, 0.95, "cloud credentials directory"),
    PathRule("/latest/meta-data", "prefix", Severity.CRITICAL, 0.95, "cloud instance metadata API"),
    PathRule("/actuator", "prefix", Severity.HIGH, 0.85, "Spring Boot actuator endpoint"),
    PathRule("/server-status", "exact", Severity.MEDIUM, 0.75, "Apache server-status leak"),
    PathRule("/.ds_store", "exact", Severity.MEDIUM, 0.75, "macOS Finder directory index"),
    PathRule("/.htpasswd", "exact", Severity.HIGH, 0.9, "HTTP basic auth password file"),
    PathRule("/web.config", "exact", Severity.HIGH, 0.85, "IIS configuration file"),
    PathRule("/api/v1/internal", "prefix", Severity.HIGH, 0.85, "internal canary API route"),
    PathRule("/backup/db.sql", "exact", Severity.HIGH, 0.9, "database dump canary"),
)
@dataclass(frozen=True)
class PatternRule:
    name: str  # unique across all rule sets
    pattern: re.Pattern[str]  # compiled once at import time
    severity: Severity
    confidence: float  # tunable starting values, not verified facts
    description: str


# Safety rules for every regex below:
#   - No nested repeats like (a+)+ (ReDoS: they can freeze the engine).
#   - Every repeat is bounded ({0,3}, {1,10}) instead of * or +.
#   - ['\x22] means "a single or double quote".
SQLI_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="union_select",
        pattern=re.compile(
            r"\bunion\b(?:\s|/\*[^*]{0,50}\*/){1,10}(?:all\s{1,5}|distinct\s{1,5})?select\b",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.85,
        description="UNION SELECT",
    ),
    PatternRule(
        name="boolean_tautology",
        # "or 1=1", "and 'a'='a". \1 and \2 repeat what was matched earlier.
        pattern=re.compile(
            r"\b(?:or|and)\s{1,3}(['\x22]?)(\w{1,20})\1\s{0,3}=\s{0,3}\1\2\1?",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.75,
        description="boolean tautology",
    ),
    PatternRule(
        name="quote_comment",
        # Comment markers only count right after a quote: admin'--
        pattern=re.compile(r"['\x22]\s{0,3}(?:--|/\*|#$)", re.IGNORECASE),
        severity=Severity.HIGH,
        confidence=0.6,
        description="quote followed by SQL comment",
    ),
    PatternRule(
        name="stacked_query",
        pattern=re.compile(
            r";\s{0,3}(?:drop\s{1,3}(?:table|database)|insert\s{1,3}into"
            r"|delete\s{1,3}from|update\s{1,3}\w{1,64}\s{1,3}set"
            r"|alter\s{1,3}table|truncate\s{1,3}table|exec(?:ute)?\s)",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.8,
        description="stacked query",
    ),
    PatternRule(
        name="time_delay",
        pattern=re.compile(
            r"\b(?:sleep\s{0,3}\(\s{0,3}\d"
            r"|benchmark\s{0,3}\(\s{0,3}\d{3,}\s{0,3},"
            r"|waitfor\s{1,3}delay\b"
            r"|pg_sleep\s{0,3}\()",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.8,
        description="time-delay function",
    ),
    PatternRule(
        name="file_access",  # from your list
        pattern=re.compile(
            r"\bload_file\s{0,3}\(|\binto\s{1,3}(?:out|dump)file\b", re.IGNORECASE
        ),
        severity=Severity.HIGH,
        confidence=0.8,
        description="SQL file access",
    ),
)

XSS_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="script_tag",
        pattern=re.compile(r"<\s{0,3}script\b", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.8,
        description="script tag",
    ),
    PatternRule(
        name="event_handler",
        # An on...= attribute INSIDE a tag. Requiring "<letter" stops "onboarding=true".
        pattern=re.compile(r"<[a-z][^>]{0,200}?[\s/\x22']on\w{1,20}\s{0,3}=", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.8,
        description="event handler in tag",
    ),
    PatternRule(
        name="javascript_scheme",
        # Known false positive: prose like "javascript: the good parts". Hence low confidence.
        pattern=re.compile(r"\bjavascript\s{0,3}:", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.5,
        description="javascript: scheme",
    ),
    PatternRule(
        name="vbscript_scheme",  # from your list
        pattern=re.compile(r"\bvbscript\s{0,3}:", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.5,
        description="vbscript: scheme",
    ),
    PatternRule(
        name="dangerous_tag",
        pattern=re.compile(r"<\s{0,3}(?:iframe|object|embed)\b", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.6,
        description="embedded-content tag",
    ),
)

# ---------------------------------------------------------------------------
# Path Traversal rules
# ---------------------------------------------------------------------------
PATH_TRAVERSAL_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="dot_dot_segment",
        # Matches ../ or ..\ as whole path segments; ignores filenames like report..final.pdf or 1..10.
        pattern=re.compile(r"(?:^|[\\/])\.\.(?:[\\/]|$)"),
        severity=Severity.HIGH,
        confidence=0.85,
        description="parent-directory traversal segment",
    ),
    PatternRule(
        name="filter_bypass_traversal",
        # Matches filter-evasion forms such as ....// or ....\\
        pattern=re.compile(r"\.{3,}[\\/]{1,2}"),
        severity=Severity.HIGH,
        confidence=0.85,
        description="multi-dot traversal bypass",
    ),
    PatternRule(
        name="sensitive_target_file",
        # Matches well-known OS target files commonly probed after traversal.
        pattern=re.compile(
            r"(?:/etc/(?:passwd|shadow|hosts)|/proc/self/environ|windows[/\\]win\.ini|boot\.ini)",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.9,
        description="sensitive OS file target",
    ),
)

# ---------------------------------------------------------------------------
# Command Injection rules
# ---------------------------------------------------------------------------
_CMD_WORDS = (
    r"id|whoami|uname|cat|ls|dir|pwd|echo|sh|bash|zsh|dash|ksh|"
    r"curl|wget|nc|ncat|netcat|python3?|perl|ruby|php|ping|nslookup|dig|"
    r"chmod|chown|rm|mv|cp|kill|ps|env|printenv|head|tail|grep|awk|sed|"
    r"find|touch|mkdir|sleep|ifconfig|ip|netstat|ss"
)

COMMAND_INJECTION_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="chained_shell_command",
        # Requires a shell separator/operator followed by a bounded command word on a word boundary.
        pattern=re.compile(
            rf"(?:;|&&|\|\||\||`|\$\()\s{{0,10}}(?:/(?:usr/)?(?:bin|sbin)/)?(?:{_CMD_WORDS})\b(?!\s*=)",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.85,
        description="shell operator followed by command word",
    ),
    PatternRule(
        name="shell_binary_path",
        # Explicit shell or interpreter binary path.
        pattern=re.compile(
            r"(?:/bin/(?:sh|bash|dash|zsh|ksh)|/usr/bin/(?:env|python3?|perl|nc|curl|wget))\b",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.85,
        description="explicit shell binary path",
    ),
    PatternRule(
        name="reverse_shell_idiom",
        # Common reverse-shell idioms.
        pattern=re.compile(
            r"(?:bash\s{1,5}-i\b|nc\s{1,5}-e\b|/dev/tcp/|mkfifo\s)",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.9,
        description="reverse shell idiom",
    ),
    PatternRule(
        name="shellshock_idiom",
        # Shellshock function-definition header/payload pattern.
        pattern=re.compile(r"\(\)\s{0,3}\{\s{0,3}:;\s{0,3}\}"),
        severity=Severity.HIGH,
        confidence=0.9,
        description="Shellshock pattern",
    ),
    PatternRule(
        name="ifs_evasion",
        # $IFS or ${IFS} used to bypass space filters.
        pattern=re.compile(r"\$ifs\b|\$\{ifs\}", re.IGNORECASE),
        severity=Severity.HIGH,
        confidence=0.85,
        description="$IFS whitespace evasion",
    ),
)

# ---------------------------------------------------------------------------
# Suspicious Request metadata constants
# ---------------------------------------------------------------------------
ALLOWED_HTTP_METHODS: frozenset[str] = frozenset(
    {"GET", "POST", "HEAD", "PUT", "DELETE", "OPTIONS", "PATCH"}
)

SCANNER_USER_AGENT_TOKENS: tuple[str, ...] = (
    "sqlmap",
    "nikto",
    "nmap",
    "masscan",
    "dirbuster",
    "gobuster",
    "feroxbuster",
    "wfuzz",
    "ffuf",
    "nuclei",
    "acunetix",
    "nessus",
    "burp",
    "zaproxy",
    "hydra",
    "wpscan",
    "zgrab",
    "censys",
    "shodan",
    "dalfox",
    "commix",
    "dirsearch",
    "subfinder",
)

# ---------------------------------------------------------------------------
# SSRF & Cloud Instance Metadata rules
# ---------------------------------------------------------------------------
SSRF_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="cloud_imds_ip",
        pattern=re.compile(
            r"(?:169\.254\.169\.254|169\.254\.170\.2|100\.100\.100\.200|metadata\.google\.internal|fd00:ec2::254)",
            re.IGNORECASE,
        ),
        severity=Severity.CRITICAL,
        confidence=0.95,
        description="cloud instance metadata IP/host probe",
    ),
    PatternRule(
        name="dangerous_uri_scheme",
        pattern=re.compile(
            r"\b(?:file|gopher|dict|ldap|ldaps|php|jar|netdoc)://",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.9,
        description="internal SSRF protocol scheme",
    ),
    PatternRule(
        name="loopback_ssrf_url",
        pattern=re.compile(
            r"https?://(?:127\.0\.0\.1|0\.0\.0\.0|localhost|\[::1\])(?::\d{1,5})?/",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.82,
        description="loopback SSRF callback URL in parameter",
    ),
)

# ---------------------------------------------------------------------------
# Server-Side Template Injection (SSTI) & JNDI rules
# ---------------------------------------------------------------------------
SSTI_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="log4j_jndi_lookup",
        pattern=re.compile(
            r"\$\{\s{0,3}(?:jndi|lower|upper|env|sys|ctx)\s{0,3}:",
            re.IGNORECASE,
        ),
        severity=Severity.CRITICAL,
        confidence=0.95,
        description="JNDI / expression injection lookup",
    ),
    PatternRule(
        name="template_eval_probe",
        pattern=re.compile(
            r"(?:\{\{|\#\{)\s{0,5}(?:\d{1,6}\s{0,3}[*+-/]\s{0,3}\d{1,6}|config\b|self\b|request\b|lipsum\b|cycler\b)",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.88,
        description="template engine expression evaluation probe",
    ),
    PatternRule(
        name="python_dunder_escape",
        pattern=re.compile(
            r"__(?:mro|subclasses|globals|builtins|import|class)__",
            re.IGNORECASE,
        ),
        severity=Severity.CRITICAL,
        confidence=0.92,
        description="Python object introspection dunder chain",
    ),
    PatternRule(
        name="freemarker_directive",
        pattern=re.compile(
            r"<#assign\b|\?new\s{0,3}\(|T\s{0,3}\(\s{0,3}java\.lang\.",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.9,
        description="Freemarker / SpringEL RCE expression",
    ),
)

# ---------------------------------------------------------------------------
# API Abuse, Auth Bypass & Prototype Pollution rules
# ---------------------------------------------------------------------------
API_ABUSE_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="jwt_alg_none",
        # Base64URL {"alg":"none" or {"alg":"NONE"
        pattern=re.compile(r"eyJhbGciOiJ(?:ub25l|Tk9ORSI)", re.IGNORECASE),
        severity=Severity.HIGH,
        confidence=0.92,
        description="JWT alg=none signature bypass attempt",
    ),
    PatternRule(
        name="prototype_pollution",
        pattern=re.compile(
            r"__proto__|constructor(?:\.|\[|\[\s{0,2}['\x22])prototype",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.88,
        description="JavaScript prototype pollution key",
    ),
    PatternRule(
        name="graphql_introspection",
        pattern=re.compile(r"\b__(?:schema|type)\b\s{0,5}[{(]", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.8,
        description="GraphQL schema introspection dump",
    ),
    PatternRule(
        name="mass_assignment_privilege",
        pattern=re.compile(
            r"(?:is_admin|isAdmin|role)\s{0,3}(?:=|:)\s{0,3}['\x22]?(?:true|1|superadmin|admin)['\x22]?",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.82,
        description="privilege flag mass-assignment attempt",
    ),
)

# ---------------------------------------------------------------------------
# Honeytoken & Planted Canary Bait rules
# ---------------------------------------------------------------------------
HONEYTOKEN_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="planted_aws_canary",
        pattern=re.compile(r"AKIA_DECOY_HONEYGRID|honeygrid-decoy-role", re.IGNORECASE),
        severity=Severity.CRITICAL,
        confidence=0.95,
        description="reused planted AWS IAM decoy canary",
    ),
    PatternRule(
        name="planted_token_canary",
        pattern=re.compile(
            r"HONEYTOKEN_DECOY_0000_DO_NOT_USE|hp_canary_decoy|repo-decoy\.internal\.local",
            re.IGNORECASE,
        ),
        severity=Severity.CRITICAL,
        confidence=0.95,
        description="reused planted credential/repo canary",
    ),
)
