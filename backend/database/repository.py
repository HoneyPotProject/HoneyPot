# All queries (create, filter, paginate, aggregate), and event helpers.

import json
import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select, func, desc
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.database.models import (
    SecurityEventModel,
    SourceObservationModel,
    AnalystAnnotationModel,
    AuditLogModel,
    UserModel,
)
from engine.rules.mitre import get_mitre_info

logger = logging.getLogger(__name__)


class UserRepository:
    @staticmethod
    async def get_by_email(
        session: AsyncSession,
        email: str,
    ) -> Optional[UserModel]:

        result = await session.execute(select(UserModel).where(UserModel.email == email))

        return result.scalar_one_or_none()

    @staticmethod
    async def get_by_identifier(
        session: AsyncSession,
        identifier: str,
    ) -> Optional[UserModel]:
        norm = identifier.strip().lower()
        result = await session.execute(
            select(UserModel).where(
                (func.lower(UserModel.email) == norm) | (func.lower(UserModel.username) == norm)
            )
        )
        return result.scalar_one_or_none()

    @staticmethod
    async def count_users(session: AsyncSession) -> int:

        result = await session.execute(select(func.count(UserModel.id)))

        return result.scalar_one()

    @staticmethod
    async def create(
        session: AsyncSession,
        username: str,
        email: str,
        password_hash: str,
    ) -> UserModel:

        user = UserModel(
            username=username,
            email=email,
            password_hash=password_hash,
            role="administrator",
        )
        session.add(user)
        await session.flush()

        return user


# from now on these class are for honeypot engine
class EventRepository:
    """
    All database operations for security events.

    Each method receives a session from the FastAPI dependency injector.
    The session is committed/rolled-back by the get_db() context manager.
    """

    @staticmethod
    async def create(session: AsyncSession, event_data: dict) -> SecurityEventModel:
        """Insert a new security event row."""
        row = SecurityEventModel(
            event_id=event_data["event_id"],
            source_ip=event_data["source_ip"],
            timestamp=event_data["timestamp"],
            attack_category=event_data["attack_category"],
            severity=event_data["severity"],
            confidence=event_data.get("confidence", 0.0),
            detector_names=json.dumps(event_data.get("detector_names", [])),
            detection_reasons=json.dumps(event_data.get("detection_reasons", [])),
            evidence=json.dumps(event_data.get("evidence", {})),
            target=event_data.get("target", "/"),
            method=event_data.get("method", "GET"),
            path=event_data.get("path", "/"),
            request_id=event_data.get("request_id", ""),
            metadata_json=json.dumps(event_data.get("metadata", {})),
        )
        session.add(row)
        await session.flush()  # Assign the auto-increment ID.
        return row

    @staticmethod
    async def get_by_event_id(session: AsyncSession, event_id: str) -> Optional[SecurityEventModel]:
        """Fetch a single event by its UUID."""
        result = await session.execute(
            select(SecurityEventModel)
            .options(selectinload(SecurityEventModel.annotations))
            .where(SecurityEventModel.event_id == event_id)
        )
        return result.scalar_one_or_none()

    @staticmethod
    async def list_events(
        session: AsyncSession,
        page: int = 1,
        page_size: int = 50,
        source_ip: str = None,
        severity: str = None,
        attack_category: str = None,
        start_time: datetime = None,
        end_time: datetime = None,
        search: str = None,
        sort_by: str = "timestamp",
        sort_dir: str = "desc",
    ) -> tuple:
        """
        Return (list_of_events, total_count) with optional filters.

        Filters are ANDed together.
        """
        query = (
            select(SecurityEventModel)
            .options(selectinload(SecurityEventModel.annotations))
        )

        # Apply filters.
        if source_ip:
            query = query.where(SecurityEventModel.source_ip == source_ip)
        if severity:
            query = query.where(SecurityEventModel.severity == severity)
        if attack_category:
            query = query.where(SecurityEventModel.attack_category == attack_category)
        if start_time:
            query = query.where(SecurityEventModel.timestamp >= start_time)
        if end_time:
            query = query.where(SecurityEventModel.timestamp <= end_time)
        if search:
            # Simple text search across path, source_ip, and detection_reasons.
            like = f"%{search}%"
            query = query.where(
                SecurityEventModel.path.like(like)
                | SecurityEventModel.source_ip.like(like)
                | SecurityEventModel.detection_reasons.like(like)
            )

        # Count total matching rows.
        count_q = select(func.count()).select_from(query.subquery())
        total = (await session.execute(count_q)).scalar_one()

        sort_map = {
            "timestamp": SecurityEventModel.timestamp,
            "severity": SecurityEventModel.severity,
            "source_ip": SecurityEventModel.source_ip,
            "attack_category": SecurityEventModel.attack_category,
            "path": SecurityEventModel.path,
        }
        sort_col = sort_map.get(sort_by, SecurityEventModel.timestamp)
        query = query.order_by(sort_col.asc() if sort_dir == "asc" else desc(sort_col))
        query = query.offset((page - 1) * page_size).limit(page_size)

        rows = (await session.execute(query)).scalars().all()
        return rows, total

    @staticmethod
    async def count_total(session: AsyncSession) -> int:
        result = await session.execute(select(func.count(SecurityEventModel.id)))
        return result.scalar_one()

    @staticmethod
    async def count_by_severity(session: AsyncSession) -> dict:
        """Return {severity: count} dictionary."""
        result = await session.execute(
            select(SecurityEventModel.severity, func.count(SecurityEventModel.id)).group_by(
                SecurityEventModel.severity
            )
        )
        return {row[0]: row[1] for row in result.fetchall()}

    @staticmethod
    async def count_by_triage(session: AsyncSession) -> dict[str, int]:
        """Return counts of events by their latest analyst triage status."""
        total = await EventRepository.count_total(session)
        rows = (
            await session.execute(
                select(
                    AnalystAnnotationModel.event_id,
                    AnalystAnnotationModel.status,
                ).order_by(AnalystAnnotationModel.id.asc())
            )
        ).fetchall()
        latest: dict[str, str] = {}
        for event_id, status_val in rows:
            latest[event_id] = status_val
        counts: dict[str, int] = {
            "new": max(0, total - len(latest)),
            "under_review": 0,
            "reviewed": 0,
            "false_positive": 0,
        }
        for st in latest.values():
            counts[st] = counts.get(st, 0) + 1
        return counts

    @staticmethod
    async def count_by_category(session: AsyncSession) -> dict:
        """Return {category: count} dictionary."""
        result = await session.execute(
            select(SecurityEventModel.attack_category, func.count(SecurityEventModel.id)).group_by(
                SecurityEventModel.attack_category
            )
        )
        return {row[0]: row[1] for row in result.fetchall()}

    @staticmethod
    async def count_by_triage(session: AsyncSession) -> dict[str, int]:
        """Return counts of events by their latest analyst triage status."""
        total = await EventRepository.count_total(session)
        rows = (
            await session.execute(
                select(
                    AnalystAnnotationModel.event_id,
                    AnalystAnnotationModel.status,
                ).order_by(AnalystAnnotationModel.id.asc())
            )
        ).fetchall()
        latest: dict[str, str] = {}
        for event_id, status_val in rows:
            latest[event_id] = status_val
        counts: dict[str, int] = {
            "new": max(0, total - len(latest)),
            "under_review": 0,
            "reviewed": 0,
            "false_positive": 0,
        }
        for st in latest.values():
            counts[st] = counts.get(st, 0) + 1
        return counts

    @staticmethod
    async def count_last_24h(session: AsyncSession) -> int:
        from datetime import timedelta

        cutoff = datetime.now(timezone.utc) - timedelta(hours=24)
        result = await session.execute(
            select(func.count(SecurityEventModel.id)).where(SecurityEventModel.timestamp >= cutoff)
        )
        return result.scalar_one()

    @staticmethod
    async def top_targets(session: AsyncSession, limit: int = 10) -> list:
        """Return [(path, count)] for the most targeted endpoints."""
        result = await session.execute(
            select(SecurityEventModel.path, func.count(SecurityEventModel.id).label("cnt"))
            .group_by(SecurityEventModel.path)
            .order_by(desc("cnt"))
            .limit(limit)
        )
        return result.fetchall()

    @staticmethod
    async def timeline(
        session: AsyncSession,
        hours: int = 24,
        bucket_minutes: int = 60,
        source_ip: str | None = None,
    ) -> list:
        """Return hourly event counts for the timeline chart."""
        from datetime import timedelta

        cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
        query = select(SecurityEventModel.timestamp).where(SecurityEventModel.timestamp >= cutoff)
        if source_ip:
            query = query.where(SecurityEventModel.source_ip == source_ip)
        result = await session.execute(query.order_by(SecurityEventModel.timestamp))
        timestamps = [row[0] for row in result.fetchall()]

        # Bucket into hourly intervals.
        buckets = {}
        for ts in timestamps:
            # Round down to the nearest hour.
            bucket_key = ts.replace(minute=0, second=0, microsecond=0)
            bucket_str = bucket_key.isoformat()
            buckets[bucket_str] = buckets.get(bucket_str, 0) + 1

        return [{"time": k, "count": v} for k, v in sorted(buckets.items())]

    @staticmethod
    async def related_events(
        session: AsyncSession,
        source_ip: str,
        exclude_id: str,
        limit: int = 10,
    ) -> list:
        result = await session.execute(
            select(SecurityEventModel)
            .where(
                SecurityEventModel.source_ip == source_ip,
                SecurityEventModel.event_id != exclude_id,
            )
            .order_by(desc(SecurityEventModel.timestamp))
            .limit(limit)
        )
        return result.scalars().all()

    @staticmethod
    async def top_sources(session: AsyncSession, limit: int = 10) -> list:
        result = await session.execute(
            select(
                SecurityEventModel.source_ip,
                func.count(SecurityEventModel.id).label("cnt"),
            )
            .group_by(SecurityEventModel.source_ip)
            .order_by(desc("cnt"))
            .limit(limit)
        )
        return result.fetchall()

    @staticmethod
    async def hourly_activity(session: AsyncSession, hours: int = 24) -> list:
        from datetime import timedelta

        cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
        result = await session.execute(
            select(SecurityEventModel.timestamp).where(SecurityEventModel.timestamp >= cutoff)
        )
        hours_map = {i: 0 for i in range(24)}
        for (ts,) in result.fetchall():
            if ts is not None:
                hours_map[ts.hour] = hours_map.get(ts.hour, 0) + 1
        return [{"hour": h, "count": hours_map[h]} for h in range(24)]

    @staticmethod
    async def forensics_summary(session: AsyncSession, limit: int = 250) -> dict:
        """Aggregate hidden payload/header/multi-vector details from recent events."""
        rows = (
            await session.execute(
                select(
                    SecurityEventModel.event_id,
                    SecurityEventModel.source_ip,
                    SecurityEventModel.attack_category,
                    SecurityEventModel.severity,
                    SecurityEventModel.method,
                    SecurityEventModel.path,
                    SecurityEventModel.detector_names,
                    SecurityEventModel.evidence,
                    SecurityEventModel.metadata_json,
                )
                .order_by(desc(SecurityEventModel.timestamp), desc(SecurityEventModel.id))
                .limit(limit)
            )
        ).fetchall()

        ua_counts: dict[str, int] = {}
        method_counts: dict[str, int] = {}
        ip_scopes: dict[str, int] = {}
        lure_counts: dict[str, int] = {}
        mitre_counts: dict[str, dict] = {}
        obfuscation_counts: dict[str, int] = {}
        client_class_counts: dict[str, int] = {}
        username_counts: dict[str, int] = {}
        anomaly_counts: dict[str, int] = {}
        kill_chain_counts: dict[str, int] = {}
        risk_grade_counts: dict[str, int] = {}
        ioc_tag_counts: dict[str, int] = {}
        decoy_services: dict[int, dict] = {}
        vpn_indicator_counts: dict[str, int] = {}
        private_ip_leaks: dict[str, int] = {}
        actor_clusters: dict[str, dict] = {}
        vpn_evasion_events = 0
        ip_rotation_events = 0
        risk_scores: list[int] = []
        proc_times: list[float] = []
        multi_vector_count = 0
        trap_cookie_count = 0
        canary_triggered_count = 0
        rule_hit_counts: dict[str, int] = {}
        payload_samples: list[dict] = []

        for eid, sip, cat, sev, method, path, dets_raw, ev_raw, meta_raw in rows:
            method_counts[method] = method_counts.get(method, 0) + 1
            try:
                dets = json.loads(dets_raw or "[]")
            except Exception:
                dets = []
            if len(dets) >= 2:
                multi_vector_count += 1

            try:
                meta = json.loads(meta_raw or "{}")
            except Exception:
                meta = {}

            if meta.get("trap_cookie_reused"):
                trap_cookie_count += 1
            if (
                meta.get("trap_cookie_reused")
                or "honeytoken_canary" in dets
                or meta.get("kill_chain_stage") == "Canary Triggered"
            ):
                canary_triggered_count += 1

            kc = meta.get("kill_chain_stage") or "Reconnaissance"
            kill_chain_counts[kc] = kill_chain_counts.get(kc, 0) + 1

            rg = meta.get("risk_grade") or (
                "CRITICAL" if sev == "critical" else ("HIGH" if sev == "high" else "ELEVATED")
            )
            risk_grade_counts[rg] = risk_grade_counts.get(rg, 0) + 1
            if isinstance(meta.get("risk_score"), (int, float)):
                risk_scores.append(int(meta["risk_score"]))
            if isinstance(meta.get("processing_ms"), (int, float)):
                proc_times.append(float(meta["processing_ms"]))

            for tag in meta.get("ioc_tags") or []:
                ioc_tag_counts[tag] = ioc_tag_counts.get(tag, 0) + 1

            vpn_likes = meta.get("vpn_proxy_likelihood", "LOW")
            vpn_inds = meta.get("vpn_masking_indicators") or []
            if vpn_likes in ("HIGH", "MEDIUM") or vpn_inds:
                vpn_evasion_events += 1
            if meta.get("ip_rotation_detected"):
                ip_rotation_events += 1
            for ind in vpn_inds:
                vpn_indicator_counts[ind] = vpn_indicator_counts.get(ind, 0) + 1
            for leaked in meta.get("header_leaked_ips") or []:
                private_ip_leaks[leaked] = private_ip_leaks.get(leaked, 0) + 1

            fp = meta.get("actor_fingerprint")
            if fp:
                cl = actor_clusters.setdefault(
                    fp,
                    {
                        "actor_fingerprint": fp,
                        "event_count": 0,
                        "ips": set(),
                        "tools": set(),
                        "highest_risk": 0,
                        "vpn_likelihood": "LOW",
                    },
                )
                cl["event_count"] += 1
                cl["ips"].add(sip)
                if meta.get("client_tool_hint"):
                    cl["tools"].add(meta["client_tool_hint"])
                rs_val = meta.get("risk_score")
                if isinstance(rs_val, (int, float)) and int(rs_val) > cl["highest_risk"]:
                    cl["highest_risk"] = int(rs_val)
                if vpn_likes == "HIGH" or (vpn_likes == "MEDIUM" and cl["vpn_likelihood"] == "LOW"):
                    cl["vpn_likelihood"] = vpn_likes

            decoy_port = meta.get("decoy_port")
            if isinstance(decoy_port, int):
                svc_entry = decoy_services.setdefault(
                    decoy_port,
                    {
                        "port": decoy_port,
                        "service": meta.get("decoy_service") or f"tcp-{decoy_port}",
                        "hits": 0,
                        "client_banners": [],
                        "tls_snis": [],
                        "commands": [],
                    },
                )
                svc_entry["hits"] += 1
                cb = meta.get("client_banner")
                if cb and cb not in svc_entry["client_banners"] and len(svc_entry["client_banners"]) < 5:
                    svc_entry["client_banners"].append(cb)
                sni = meta.get("tls_sni")
                if sni and sni not in svc_entry["tls_snis"] and len(svc_entry["tls_snis"]) < 5:
                    svc_entry["tls_snis"].append(sni)
                for pcmd in meta.get("probe_commands") or []:
                    if pcmd not in svc_entry["commands"] and len(svc_entry["commands"]) < 6:
                        svc_entry["commands"].append(pcmd)

            lure = meta.get("decoy_lure")
            if lure:
                lure_counts[lure] = lure_counts.get(lure, 0) + 1

            c_class = meta.get("client_class")
            if c_class:
                client_class_counts[c_class] = client_class_counts.get(c_class, 0) + 1

            attempted_user = meta.get("attempted_username")
            if attempted_user:
                username_counts[attempted_user] = username_counts.get(attempted_user, 0) + 1

            for obf in meta.get("obfuscation_techniques") or []:
                obfuscation_counts[obf] = obfuscation_counts.get(obf, 0) + 1

            for anom in meta.get("header_anomalies") or []:
                anomaly_counts[anom] = anomaly_counts.get(anom, 0) + 1

            mitre = meta.get("mitre") or get_mitre_info(cat)
            tid = mitre.get("technique_id", "T1595")
            if tid not in mitre_counts:
                mitre_counts[tid] = {
                    "technique_id": tid,
                    "technique_name": mitre.get("technique_name", ""),
                    "tactic": mitre.get("tactic", ""),
                    "count": 0,
                }
            mitre_counts[tid]["count"] += 1

            ua = meta.get("user_agent") or "(none)"
            ua_counts[ua] = ua_counts.get(ua, 0) + 1

            scope = meta.get("ip_scope") or "unknown"
            ip_scopes[scope] = ip_scopes.get(scope, 0) + 1

            for rule in meta.get("matched_rules") or []:
                rname = rule.get("detector") or "unknown"
                rule_hit_counts[rname] = rule_hit_counts.get(rname, 0) + 1

            try:
                ev = json.loads(ev_raw or "{}")
            except Exception:
                ev = {}

            if len(payload_samples) < 12 and (ev or meta.get("body_preview") or meta.get("redacted_query_params")):
                payload_samples.append(
                    {
                        "event_id": eid,
                        "source_ip": sip,
                        "attack_category": cat,
                        "severity": sev,
                        "method": method,
                        "path": path,
                        "detectors": dets,
                        "evidence": ev,
                        "user_agent": meta.get("user_agent", ""),
                        "body_preview": meta.get("body_preview", ""),
                        "decoded_path": meta.get("decoded_path", ""),
                        "decoded_body_preview": meta.get("decoded_body_preview", ""),
                        "query_params": meta.get("redacted_query_params", {}),
                        "decoy_lure": lure or "",
                        "decoy_status_code": meta.get("decoy_status_code"),
                        "mitre": mitre,
                        "behavior_score": meta.get("behavior_score"),
                        "source_port": meta.get("source_port"),
                        "client_class": c_class or "",
                        "client_tool_hint": meta.get("client_tool_hint", ""),
                        "obfuscation_techniques": meta.get("obfuscation_techniques") or [],
                        "attempted_username": attempted_user or "",
                        "forwarded_for": meta.get("forwarded_for", ""),
                        "payload_sha256": meta.get("payload_sha256", ""),
                        "risk_score": meta.get("risk_score"),
                        "risk_grade": meta.get("risk_grade", ""),
                        "kill_chain_stage": meta.get("kill_chain_stage", ""),
                    }
                )

        top_uas = [
            {"user_agent": k, "count": v}
            for k, v in sorted(ua_counts.items(), key=lambda x: x[1], reverse=True)[:8]
        ]
        top_usernames = [
            {"username": k, "count": v}
            for k, v in sorted(username_counts.items(), key=lambda x: x[1], reverse=True)[:10]
        ]
        mitre_list = sorted(mitre_counts.values(), key=lambda x: x["count"], reverse=True)
        cluster_list = [
            {
                "actor_fingerprint": c["actor_fingerprint"],
                "event_count": c["event_count"],
                "distinct_ips": len(c["ips"]),
                "ips": sorted(c["ips"])[:8],
                "tools": sorted(c["tools"])[:5],
                "highest_risk": c["highest_risk"],
                "vpn_likelihood": c["vpn_likelihood"],
            }
            for c in sorted(actor_clusters.values(), key=lambda x: (len(x["ips"]), x["event_count"]), reverse=True)[:10]
        ]
        leaked_list = [
            {"ip": k, "count": v}
            for k, v in sorted(private_ip_leaks.items(), key=lambda x: x[1], reverse=True)[:10]
        ]
        return {
            "sampled_events": len(rows),
            "multi_vector_events": multi_vector_count,
            "trap_cookie_reused_events": trap_cookie_count,
            "canary_triggered_events": canary_triggered_count,
            "vpn_evasion_events": vpn_evasion_events,
            "ip_rotation_events": ip_rotation_events,
            "vpn_indicator_distribution": vpn_indicator_counts,
            "private_ip_leaks": leaked_list,
            "actor_clusters": cluster_list,
            "avg_risk_score": round(sum(risk_scores) / len(risk_scores), 1) if risk_scores else 0.0,
            "avg_processing_ms": round(sum(proc_times) / len(proc_times), 2) if proc_times else 0.0,
            "kill_chain_distribution": kill_chain_counts,
            "risk_grade_distribution": risk_grade_counts,
            "ioc_tags_distribution": ioc_tag_counts,
            "decoy_services_probed": sorted(decoy_services.values(), key=lambda x: x["port"]),
            "method_distribution": method_counts,
            "ip_scope_distribution": ip_scopes,
            "lure_distribution": lure_counts,
            "mitre_techniques": mitre_list,
            "obfuscation_distribution": obfuscation_counts,
            "client_class_distribution": client_class_counts,
            "header_anomalies_distribution": anomaly_counts,
            "usernames_tried": top_usernames,
            "top_user_agents": top_uas,
            "rule_hit_counts": rule_hit_counts,
            "payload_samples": payload_samples,
        }

    @staticmethod
    async def export_ioc_bundle(session: AsyncSession, limit: int = 300) -> dict:
        """Build a deduplicated threat intelligence IOC bundle from recent events."""
        rows = (
            await session.execute(
                select(
                    SecurityEventModel.source_ip,
                    SecurityEventModel.attack_category,
                    SecurityEventModel.severity,
                    SecurityEventModel.path,
                    SecurityEventModel.metadata_json,
                )
                .order_by(desc(SecurityEventModel.timestamp), desc(SecurityEventModel.id))
                .limit(limit)
            )
        ).fetchall()

        ips: dict[str, dict] = {}
        payload_hashes: set[str] = set()
        paths: dict[str, int] = {}
        user_agents: dict[str, int] = {}
        usernames: set[str] = set()
        mitre_ids: set[str] = set()

        for sip, cat, sev, path, meta_raw in rows:
            entry = ips.setdefault(sip, {"source_ip": sip, "hits": 0, "highest_severity": sev, "categories": set()})
            entry["hits"] += 1
            entry["categories"].add(cat)
            if sev == "critical" or (sev == "high" and entry["highest_severity"] not in ("critical", "high")):
                entry["highest_severity"] = sev
            paths[path] = paths.get(path, 0) + 1
            try:
                meta = json.loads(meta_raw or "{}")
            except Exception:
                meta = {}
            if meta.get("payload_sha256"):
                payload_hashes.add(meta["payload_sha256"])
            if meta.get("user_agent"):
                ua = meta["user_agent"]
                user_agents[ua] = user_agents.get(ua, 0) + 1
            if meta.get("attempted_username"):
                usernames.add(meta["attempted_username"])
            if isinstance(meta.get("mitre"), dict) and meta["mitre"].get("technique_id"):
                mitre_ids.add(meta["mitre"]["technique_id"])

        return {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "sampled_events": len(rows),
            "source_ips": [
                {
                    "source_ip": v["source_ip"],
                    "hits": v["hits"],
                    "highest_severity": v["highest_severity"],
                    "categories": sorted(v["categories"]),
                }
                for v in sorted(ips.values(), key=lambda x: x["hits"], reverse=True)[:50]
            ],
            "payload_sha256": sorted(payload_hashes)[:100],
            "top_targeted_paths": [
                {"path": k, "hits": v}
                for k, v in sorted(paths.items(), key=lambda x: x[1], reverse=True)[:25]
            ],
            "attacker_user_agents": [
                {"user_agent": k, "hits": v}
                for k, v in sorted(user_agents.items(), key=lambda x: x[1], reverse=True)[:25]
            ],
            "attempted_usernames": sorted(usernames)[:50],
            "mitre_techniques": sorted(mitre_ids),
        }


class SourceRepository:
    """Database operations for source observations (per-IP aggregates)."""

    @staticmethod
    async def upsert(session: AsyncSession, source_ip: str, event_data: dict):
        """Create or update the aggregated stats for a source IP."""
        result = await session.execute(
            select(SourceObservationModel).where(SourceObservationModel.source_ip == source_ip)
        )
        obs = result.scalar_one_or_none()
        now = datetime.now(timezone.utc)

        if obs is None:
            # First event from this IP.
            obs = SourceObservationModel(
                source_ip=source_ip,
                first_seen=now,
                last_seen=now,
                total_events=1,
                last_category=event_data.get("attack_category"),
                category_counts=json.dumps({event_data.get("attack_category", "unknown"): 1}),
                severity_counts=json.dumps({event_data.get("severity", "low"): 1}),
            )
            session.add(obs)
        else:
            # Update existing record.
            obs.last_seen = now
            obs.total_events += 1
            obs.last_category = event_data.get("attack_category")

            # Update category counts.
            cats = json.loads(obs.category_counts)
            cat = event_data.get("attack_category", "unknown")
            cats[cat] = cats.get(cat, 0) + 1
            obs.category_counts = json.dumps(cats)

            # Update severity counts.
            sevs = json.loads(obs.severity_counts)
            sev = event_data.get("severity", "low")
            sevs[sev] = sevs.get(sev, 0) + 1
            obs.severity_counts = json.dumps(sevs)

    @staticmethod
    async def list_sources(session: AsyncSession, page: int = 1, page_size: int = 50) -> tuple:
        query = select(SourceObservationModel).order_by(desc(SourceObservationModel.last_seen))
        count_q = select(func.count()).select_from(query.subquery())
        total = (await session.execute(count_q)).scalar_one()
        query = query.offset((page - 1) * page_size).limit(page_size)
        rows = (await session.execute(query)).scalars().all()
        return rows, total

    @staticmethod
    async def latest_metadata_by_ips(session: AsyncSession, ips: list[str]) -> dict[str, dict]:
        """Fetch latest metadata_json for each given source IP."""
        if not ips:
            return {}
        out: dict[str, dict] = {}
        for ip in ips:
            res = await session.execute(
                select(SecurityEventModel.metadata_json)
                .where(SecurityEventModel.source_ip == ip)
                .order_by(desc(SecurityEventModel.timestamp), desc(SecurityEventModel.id))
                .limit(1)
            )
            raw = res.scalar_one_or_none()
            if raw:
                try:
                    out[ip] = json.loads(raw)
                except Exception:
                    out[ip] = {}
            else:
                out[ip] = {}
        return out

    @staticmethod
    async def list_audit_logs(session: AsyncSession, limit: int = 50) -> list[AuditLogModel]:
        res = await session.execute(
            select(AuditLogModel).order_by(desc(AuditLogModel.timestamp), desc(AuditLogModel.id)).limit(limit)
        )
        return list(res.scalars().all())

    @staticmethod
    async def get_ip_flags(session: AsyncSession, ips: list[str] | None = None) -> dict[str, dict]:
        """Return latest watchlist/flag status per IP stored in audit_log."""
        q = (
            select(AuditLogModel)
            .where(AuditLogModel.action == "ip_flag_updated")
            .order_by(AuditLogModel.id.asc())
        )
        if ips:
            q = q.where(AuditLogModel.source_ip.in_(ips))
        rows = (await session.execute(q)).scalars().all()
        flags: dict[str, dict] = {}
        for row in rows:
            if not row.source_ip:
                continue
            try:
                parsed = json.loads(row.detail or "{}")
            except Exception:
                parsed = {}
            flags[row.source_ip] = {
                "flag": parsed.get("flag", "none"),
                "note": parsed.get("note", ""),
                "updated_at": row.timestamp.isoformat() if row.timestamp else None,
            }
        return flags

    @staticmethod
    async def build_source_dossier(session: AsyncSession, source_ip: str, limit: int = 200) -> dict:
        """Aggregate deep attacker/client forensic profile for one observed source IP."""
        rows = (
            await session.execute(
                select(
                    SecurityEventModel.attack_category,
                    SecurityEventModel.method,
                    SecurityEventModel.path,
                    SecurityEventModel.metadata_json,
                )
                .where(SecurityEventModel.source_ip == source_ip)
                .order_by(desc(SecurityEventModel.timestamp), desc(SecurityEventModel.id))
                .limit(limit)
            )
        ).fetchall()

        tools: dict[str, int] = {}
        classes: dict[str, int] = {}
        usernames: dict[str, int] = {}
        obfuscations: dict[str, int] = {}
        anomalies: dict[str, int] = {}
        lures: dict[str, int] = {}
        mitre_map: dict[str, dict] = {}
        paths: dict[str, int] = {}
        kill_chain_stages: dict[str, int] = {}
        decoy_services_touched: dict[str, int] = {}
        actor_fingerprints: dict[str, int] = {}
        vpn_indicators: dict[str, int] = {}
        header_leaked_ips: set[str] = set()
        linked_vpn_ips: set[str] = set()
        max_risk_score = 0
        forwarded_claims: set[str] = set()
        ports_seen: list[int] = []
        trap_cookie_reused = 0
        latest_scope = "unknown"

        for idx, (cat, method, path, meta_raw) in enumerate(rows):
            key_path = f"{method} {path}"
            paths[key_path] = paths.get(key_path, 0) + 1
            try:
                meta = json.loads(meta_raw or "{}")
            except Exception:
                meta = {}

            if idx == 0 and meta.get("ip_scope"):
                latest_scope = meta["ip_scope"]

            ua = meta.get("user_agent")
            if ua:
                tools[ua] = tools.get(ua, 0) + 1
            c_class = meta.get("client_class")
            if c_class:
                classes[c_class] = classes.get(c_class, 0) + 1
            u = meta.get("attempted_username")
            if u:
                usernames[u] = usernames.get(u, 0) + 1
            for obf in meta.get("obfuscation_techniques") or []:
                obfuscations[obf] = obfuscations.get(obf, 0) + 1
            for anom in meta.get("header_anomalies") or []:
                anomalies[anom] = anomalies.get(anom, 0) + 1
            lure = meta.get("decoy_lure")
            if lure:
                lures[lure] = lures.get(lure, 0) + 1
            if meta.get("trap_cookie_reused"):
                trap_cookie_reused += 1
            xff = meta.get("forwarded_for")
            if xff:
                forwarded_claims.add(xff)
            sp = meta.get("source_port")
            if isinstance(sp, int) and sp not in ports_seen and len(ports_seen) < 12:
                ports_seen.append(sp)
            kc = meta.get("kill_chain_stage")
            if kc:
                kill_chain_stages[kc] = kill_chain_stages.get(kc, 0) + 1
            rs = meta.get("risk_score")
            if isinstance(rs, (int, float)) and int(rs) > max_risk_score:
                max_risk_score = int(rs)
            dsvc = meta.get("decoy_service")
            if dsvc:
                decoy_services_touched[dsvc] = decoy_services_touched.get(dsvc, 0) + 1
            fp = meta.get("actor_fingerprint")
            if fp:
                actor_fingerprints[fp] = actor_fingerprints.get(fp, 0) + 1
            for ind in meta.get("vpn_masking_indicators") or []:
                vpn_indicators[ind] = vpn_indicators.get(ind, 0) + 1
            for lip in meta.get("header_leaked_ips") or []:
                header_leaked_ips.add(lip)
            for lnk in meta.get("linked_ips") or []:
                if lnk != source_ip:
                    linked_vpn_ips.add(lnk)

            mitre = meta.get("mitre") or get_mitre_info(cat)
            tid = mitre.get("technique_id", "T1595")
            if tid not in mitre_map:
                mitre_map[tid] = {
                    "technique_id": tid,
                    "technique_name": mitre.get("technique_name", ""),
                    "tactic": mitre.get("tactic", ""),
                    "count": 0,
                }
            mitre_map[tid]["count"] += 1

        return {
            "ip_scope": latest_scope,
            "tools_observed": [
                {"user_agent": k, "count": v}
                for k, v in sorted(tools.items(), key=lambda x: x[1], reverse=True)[:10]
            ],
            "client_classes": classes,
            "usernames_tried": [
                {"username": k, "count": v}
                for k, v in sorted(usernames.items(), key=lambda x: x[1], reverse=True)[:15]
            ],
            "obfuscation_counts": obfuscations,
            "header_anomalies": anomalies,
            "decoy_lures_triggered": lures,
            "trap_cookie_reused_count": trap_cookie_reused,
            "forwarded_ips_claimed": sorted(forwarded_claims)[:10],
            "source_ports_seen": ports_seen,
            "kill_chain_stages": kill_chain_stages,
            "max_risk_score": max_risk_score,
            "decoy_services_touched": decoy_services_touched,
            "actor_fingerprints": [
                {"fingerprint": k, "count": v}
                for k, v in sorted(actor_fingerprints.items(), key=lambda x: x[1], reverse=True)[:8]
            ],
            "vpn_masking_indicators": vpn_indicators,
            "header_leaked_ips": sorted(header_leaked_ips)[:10],
            "linked_vpn_ips": sorted(linked_vpn_ips)[:10],
            "mitre_techniques": sorted(mitre_map.values(), key=lambda x: x["count"], reverse=True),
            "top_paths": [
                {"path": k, "count": v}
                for k, v in sorted(paths.items(), key=lambda x: x[1], reverse=True)[:10]
            ],
        }

    @staticmethod
    async def get_by_ip(session: AsyncSession, ip: str) -> Optional[SourceObservationModel]:
        result = await session.execute(
            select(SourceObservationModel).where(SourceObservationModel.source_ip == ip)
        )
        return result.scalar_one_or_none()

    @staticmethod
    async def count_unique_ips(session: AsyncSession) -> int:
        result = await session.execute(select(func.count(SourceObservationModel.id)))
        return result.scalar_one()

    @staticmethod
    async def write_audit(
        session: AsyncSession,
        actor: str,
        action: str,
        detail: str | None = None,
        source_ip: str | None = None,
    ) -> None:
        session.add(
            AuditLogModel(
                actor=actor,
                action=action,
                detail=detail,
                source_ip=source_ip,
            )
        )
