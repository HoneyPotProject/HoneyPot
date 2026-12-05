"""MITRE ATT&CK Enterprise mapping for each honeypot AttackCategory."""

from dataclasses import dataclass

from engine.core.detection import AttackCategory


@dataclass(frozen=True)
class MitreTechnique:
    technique_id: str
    technique_name: str
    tactic: str
    summary: str


MITRE_MAPPING: dict[str, MitreTechnique] = {
    AttackCategory.DIRECTORY_ENUMERATION.value: MitreTechnique(
        technique_id="T1083",
        technique_name="File and Directory Discovery",
        tactic="Discovery",
        summary="Probing for hidden configuration, repository, or admin paths",
    ),
    AttackCategory.ENDPOINT_ENUMERATION.value: MitreTechnique(
        technique_id="T1595.003",
        technique_name="Active Scanning: Wordlist Scanning",
        tactic="Reconnaissance",
        summary="Rapid discovery of application routes using path wordlists",
    ),
    AttackCategory.SQL_INJECTION.value: MitreTechnique(
        technique_id="T1190",
        technique_name="Exploit Public-Facing Application (SQLi)",
        tactic="Initial Access",
        summary="Injecting SQL syntax patterns into parameters or body",
    ),
    AttackCategory.XSS.value: MitreTechnique(
        technique_id="T1189",
        technique_name="Drive-by Compromise (XSS Pattern)",
        tactic="Initial Access",
        summary="Injecting HTML or script execution payloads into input",
    ),
    AttackCategory.PATH_TRAVERSAL.value: MitreTechnique(
        technique_id="T1083",
        technique_name="File and Directory Discovery (Path Traversal)",
        tactic="Discovery",
        summary="Attempting directory escape sequences to probe OS files",
    ),
    AttackCategory.COMMAND_INJECTION.value: MitreTechnique(
        technique_id="T1059",
        technique_name="Command and Scripting Interpreter",
        tactic="Execution",
        summary="Injecting shell operators paired with command tokens",
    ),
    AttackCategory.BRUTE_FORCE.value: MitreTechnique(
        technique_id="T1110",
        technique_name="Brute Force",
        tactic="Credential Access",
        summary="Repeated authentication attempts against decoy login forms",
    ),
    AttackCategory.SUSPICIOUS_REQUEST.value: MitreTechnique(
        technique_id="T1595.002",
        technique_name="Active Scanning: Vulnerability Scanning",
        tactic="Reconnaissance",
        summary="Anomalous HTTP methods, headers, or scanner fingerprints",
    ),
    AttackCategory.PORT_SCAN.value: MitreTechnique(
        technique_id="T1046",
        technique_name="Network Service Discovery",
        tactic="Discovery",
        summary="Connect-style port sweeping across multiple decoy TCP services",
    ),
}


def get_mitre_info(category: AttackCategory | str) -> dict[str, str]:
    key = category.value if hasattr(category, "value") else str(category)
    tech = MITRE_MAPPING.get(key)
    if tech is None:
        return {
            "technique_id": "T1595",
            "technique_name": "Active Scanning",
            "tactic": "Reconnaissance",
            "summary": "Unclassified automated probing behavior",
        }
    return {
        "technique_id": tech.technique_id,
        "technique_name": tech.technique_name,
        "tactic": tech.tactic,
        "summary": tech.summary,
    }
