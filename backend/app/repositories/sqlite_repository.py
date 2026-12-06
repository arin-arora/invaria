from __future__ import annotations

import json
import sqlite3
import threading
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

from app.repositories.base import (
    IdempotencyConflictError,
    RepositoryError,
    SafetyRepository,
)
from app.schemas.conversation import ConversationRecordSchema
from app.schemas.incident import (
    IncidentAuditEntrySchema,
    IncidentRecordSchema,
    ReviewStatus,
)
from app.schemas.policy import SafetyFinding


class SQLiteSafetyRepository(SafetyRepository):
    """
    SQLite implementation of SafetyRepository with explicit transactions,
    foreign-key constraints, and idempotent evaluation persistence.
    """

    def __init__(self, db_path: str = './invaria.db') -> None:
        self.db_path = db_path
        self._lock = threading.RLock()
        if db_path != ':memory:':
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._persistent_conn: Optional[sqlite3.Connection] = None
        if db_path == ':memory:':
            # Keep single connection alive for in-memory test DBs.
            self._persistent_conn = self._open_connection()
        self._init_schema()

    def _open_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(
            self.db_path,
            timeout=30.0,
            check_same_thread=False,
            isolation_level=None,
        )
        conn.row_factory = sqlite3.Row
        conn.execute('PRAGMA foreign_keys = ON;')
        conn.execute('PRAGMA busy_timeout = 15000;')
        if self.db_path != ':memory:':
            conn.execute('PRAGMA journal_mode = WAL;')
        return conn

    def _get_connection(self) -> tuple[sqlite3.Connection, bool]:
        if self._persistent_conn is not None:
            return self._persistent_conn, False
        return self._open_connection(), True

    def close(self) -> None:
        if self._persistent_conn is not None:
            self._persistent_conn.close()
            self._persistent_conn = None

    def _init_schema(self) -> None:
        conn, should_close = self._get_connection()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS conversations (
                    call_id TEXT PRIMARY KEY,
                    agent_id TEXT NOT NULL,
                    agent_name TEXT NOT NULL,
                    workflow TEXT NOT NULL,
                    started_at TEXT NOT NULL,
                    duration_sec INTEGER NOT NULL CHECK (duration_sec >= 0),
                    risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
                    overall_severity TEXT NOT NULL CHECK (overall_severity IN ('critical', 'high', 'medium', 'low', 'none')),
                    compliance_status TEXT NOT NULL CHECK (compliance_status IN ('Compliant', 'Flagged', 'Violation Confirmed')),
                    policy_version TEXT NOT NULL,
                    policy_fingerprint TEXT NOT NULL,
                    evaluation_hash TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS findings (
                    finding_id TEXT NOT NULL,
                    call_id TEXT NOT NULL REFERENCES conversations(call_id) ON DELETE CASCADE,
                    policy_or_invariant_id TEXT NOT NULL,
                    rule_version TEXT NOT NULL,
                    policy_version TEXT NOT NULL,
                    severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
                    segment_id TEXT,
                    segment_key TEXT NOT NULL,
                    category TEXT,
                    explanation TEXT NOT NULL CHECK (length(trim(explanation)) > 0),
                    evidence TEXT NOT NULL CHECK (length(trim(evidence)) > 0),
                    timestamp TEXT NOT NULL,
                    PRIMARY KEY (finding_id, policy_version),
                    UNIQUE(call_id, policy_or_invariant_id, segment_key, policy_version)
                );

                CREATE TABLE IF NOT EXISTS incidents (
                    incident_id TEXT PRIMARY KEY,
                    call_id TEXT NOT NULL REFERENCES conversations(call_id) ON DELETE CASCADE,
                    finding_id TEXT NOT NULL,
                    policy_version TEXT NOT NULL,
                    policy_id TEXT NOT NULL,
                    policy_name TEXT NOT NULL,
                    violation_category TEXT NOT NULL,
                    severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
                    detection_timestamp TEXT NOT NULL,
                    agent_id TEXT NOT NULL,
                    agent_name TEXT NOT NULL,
                    review_status TEXT NOT NULL CHECK (review_status IN ('Open', 'Acknowledged', 'Under Review', 'Reviewed', 'Resolved', 'Escalated')),
                    evidence TEXT NOT NULL,
                    detection_explanation TEXT NOT NULL,
                    recommended_action TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    UNIQUE(finding_id, policy_version),
                    FOREIGN KEY (finding_id, policy_version) REFERENCES findings(finding_id, policy_version) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS evaluation_runs (
                    call_id TEXT NOT NULL REFERENCES conversations(call_id) ON DELETE CASCADE,
                    policy_version TEXT NOT NULL,
                    policy_fingerprint TEXT NOT NULL,
                    evaluation_hash TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    PRIMARY KEY (call_id, policy_version)
                );

                CREATE INDEX IF NOT EXISTS idx_findings_call_id ON findings(call_id);
                CREATE INDEX IF NOT EXISTS idx_incidents_call_id ON incidents(call_id);
                CREATE INDEX IF NOT EXISTS idx_incidents_severity_status ON incidents(severity, review_status);
                """
            )
            self._migrate_incidents_status_constraint(conn)
        finally:
            if should_close:
                conn.close()

    def _migrate_incidents_status_constraint(self, conn: sqlite3.Connection) -> None:
        """Upgrade legacy incidents tables whose CHECK constraint excludes 'Acknowledged'."""
        row = conn.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='incidents'"
        ).fetchone()
        if row is None:
            return
        ddl = row['sql'] or ''
        if "'Acknowledged'" in ddl:
            return

        conn.execute('PRAGMA foreign_keys = OFF;')
        try:
            conn.execute('BEGIN IMMEDIATE;')
            conn.execute(
                """
                CREATE TABLE incidents__migrated (
                    incident_id TEXT PRIMARY KEY,
                    call_id TEXT NOT NULL REFERENCES conversations(call_id) ON DELETE CASCADE,
                    finding_id TEXT NOT NULL,
                    policy_version TEXT NOT NULL,
                    policy_id TEXT NOT NULL,
                    policy_name TEXT NOT NULL,
                    violation_category TEXT NOT NULL,
                    severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
                    detection_timestamp TEXT NOT NULL,
                    agent_id TEXT NOT NULL,
                    agent_name TEXT NOT NULL,
                    review_status TEXT NOT NULL CHECK (review_status IN ('Open', 'Acknowledged', 'Under Review', 'Reviewed', 'Resolved', 'Escalated')),
                    evidence TEXT NOT NULL,
                    detection_explanation TEXT NOT NULL,
                    recommended_action TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    UNIQUE(finding_id, policy_version),
                    FOREIGN KEY (finding_id, policy_version) REFERENCES findings(finding_id, policy_version) ON DELETE CASCADE
                );
                """
            )
            conn.execute('INSERT INTO incidents__migrated SELECT * FROM incidents;')
            conn.execute('DROP TABLE incidents;')
            conn.execute('ALTER TABLE incidents__migrated RENAME TO incidents;')
            conn.execute('CREATE INDEX IF NOT EXISTS idx_incidents_call_id ON incidents(call_id);')
            conn.execute('CREATE INDEX IF NOT EXISTS idx_incidents_severity_status ON incidents(severity, review_status);')
            conn.execute('COMMIT;')
        except Exception:
            if conn.in_transaction:
                conn.execute('ROLLBACK;')
            raise
        finally:
            conn.execute('PRAGMA foreign_keys = ON;')

    def _insert_findings_and_incidents(
        self,
        conn: sqlite3.Connection,
        record: ConversationRecordSchema,
        incidents: list[IncidentRecordSchema],
    ) -> None:
        for finding in record.findings:
            conn.execute(
                """
                INSERT INTO findings (
                    finding_id, call_id, policy_or_invariant_id, rule_version,
                    policy_version, severity, segment_id, segment_key,
                    category, explanation, evidence, timestamp
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    finding.finding_id,
                    finding.conversation_id,
                    finding.policy_or_invariant_id,
                    finding.rule_version,
                    record.policy_version,
                    finding.severity,
                    finding.segment_id,
                    finding.segment_id or '',
                    finding.category,
                    finding.explanation,
                    finding.evidence,
                    finding.timestamp.isoformat(),
                ),
            )

        for inc in incidents:
            conn.execute(
                """
                INSERT INTO incidents (
                    incident_id, call_id, finding_id, policy_version, policy_id, policy_name,
                    violation_category, severity, detection_timestamp,
                    agent_id, agent_name, review_status, evidence,
                    detection_explanation, recommended_action, payload_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    inc.incident_id,
                    inc.call_id,
                    inc.finding_id or '',
                    record.policy_version,
                    inc.policy_id,
                    inc.policy_name,
                    inc.violation_category,
                    inc.severity,
                    inc.detection_timestamp,
                    inc.agent_id,
                    inc.agent_name,
                    inc.review_status,
                    inc.evidence,
                    inc.detection_explanation,
                    inc.recommended_action,
                    inc.model_dump_json(by_alias=True),
                ),
            )

    def save_evaluation_bundle(
        self,
        record: ConversationRecordSchema,
        incidents: list[IncidentRecordSchema],
    ) -> tuple[ConversationRecordSchema, bool]:
        with self._lock:
            conn, should_close = self._get_connection()
            try:
                conn.execute('BEGIN IMMEDIATE;')
                existing_run = conn.execute(
                    """
                    SELECT evaluation_hash, payload_json
                    FROM evaluation_runs
                    WHERE call_id = ? AND policy_version = ?
                    """,
                    (record.call_id, record.policy_version),
                ).fetchone()

                if existing_run is not None:
                    if existing_run['evaluation_hash'] == record.evaluation_hash:
                        conn.execute('COMMIT;')
                        stored = ConversationRecordSchema.model_validate_json(
                            existing_run['payload_json']
                        )
                        replayed = stored.model_copy(update={'idempotent_replay': True})
                        return replayed, True

                    conn.execute('ROLLBACK;')
                    raise IdempotencyConflictError(
                        f'Conversation "{record.call_id}" already evaluated under policy '
                        f'version "{record.policy_version}" with a different payload.'
                    )

                existing_conv = conn.execute(
                    'SELECT call_id FROM conversations WHERE call_id = ?',
                    (record.call_id,),
                ).fetchone()

                now_iso = datetime.now(timezone.utc).isoformat()
                payload_json = record.model_dump_json(by_alias=True)

                if existing_conv is not None:
                    conn.execute(
                        """
                        UPDATE conversations
                        SET agent_id = ?, agent_name = ?, workflow = ?, started_at = ?,
                            duration_sec = ?, risk_score = ?, overall_severity = ?,
                            compliance_status = ?, policy_version = ?, policy_fingerprint = ?,
                            evaluation_hash = ?, payload_json = ?
                        WHERE call_id = ?
                        """,
                        (
                            record.agent_id,
                            record.agent_name,
                            record.workflow,
                            record.started_at,
                            record.duration_sec,
                            record.risk_score,
                            record.overall_severity,
                            record.compliance_status,
                            record.policy_version,
                            record.policy_fingerprint or '',
                            record.evaluation_hash or '',
                            payload_json,
                            record.call_id,
                        ),
                    )
                else:
                    conn.execute(
                        """
                        INSERT INTO conversations (
                            call_id, agent_id, agent_name, workflow, started_at,
                            duration_sec, risk_score, overall_severity, compliance_status,
                            policy_version, policy_fingerprint, evaluation_hash,
                            payload_json, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            record.call_id,
                            record.agent_id,
                            record.agent_name,
                            record.workflow,
                            record.started_at,
                            record.duration_sec,
                            record.risk_score,
                            record.overall_severity,
                            record.compliance_status,
                            record.policy_version,
                            record.policy_fingerprint or '',
                            record.evaluation_hash or '',
                            payload_json,
                            now_iso,
                        ),
                    )

                conn.execute(
                    """
                    INSERT INTO evaluation_runs (
                        call_id, policy_version, policy_fingerprint,
                        evaluation_hash, payload_json, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        record.call_id,
                        record.policy_version,
                        record.policy_fingerprint or '',
                        record.evaluation_hash or '',
                        payload_json,
                        now_iso,
                    ),
                )
                self._insert_findings_and_incidents(conn, record, incidents)
                conn.execute('COMMIT;')
                return record, False
            except IdempotencyConflictError:
                raise
            except sqlite3.Error as exc:
                try:
                    conn.execute('ROLLBACK;')
                except sqlite3.Error:
                    pass
                raise RepositoryError(f'SQLite transaction failed: {exc}') from exc
            finally:
                if should_close:
                    conn.close()

    def get_conversation(self, call_id: str) -> Optional[ConversationRecordSchema]:
        conn, should_close = self._get_connection()
        try:
            row = conn.execute(
                'SELECT payload_json FROM conversations WHERE call_id = ?',
                (call_id,),
            ).fetchone()
            if row is None:
                return None
            return ConversationRecordSchema.model_validate_json(row['payload_json'])
        finally:
            if should_close:
                conn.close()

    def get_findings_by_conversation(
        self,
        call_id: str,
        policy_version: Optional[str] = None,
    ) -> list[SafetyFinding]:
        conn, should_close = self._get_connection()
        try:
            if policy_version is not None:
                rows = conn.execute(
                    """
                    SELECT * FROM findings
                    WHERE call_id = ? AND policy_version = ?
                    ORDER BY policy_or_invariant_id ASC, segment_key ASC, finding_id ASC
                    """,
                    (call_id, policy_version),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT * FROM findings
                    WHERE call_id = ?
                    ORDER BY policy_version ASC, policy_or_invariant_id ASC, segment_key ASC, finding_id ASC
                    """,
                    (call_id,),
                ).fetchall()

            return [
                SafetyFinding(
                    finding_id=r['finding_id'],
                    conversation_id=r['call_id'],
                    policy_or_invariant_id=r['policy_or_invariant_id'],
                    severity=r['severity'],
                    explanation=r['explanation'],
                    evidence=r['evidence'],
                    timestamp=datetime.fromisoformat(r['timestamp']),
                    segment_id=r['segment_id'],
                    category=r['category'],
                    rule_version=r['rule_version'],
                )
                for r in rows
            ]
        finally:
            if should_close:
                conn.close()

    def list_conversations(self) -> list[ConversationRecordSchema]:
        conn, should_close = self._get_connection()
        try:
            rows = conn.execute(
                'SELECT payload_json FROM conversations ORDER BY created_at DESC, call_id ASC'
            ).fetchall()
            return [
                ConversationRecordSchema.model_validate_json(r['payload_json'])
                for r in rows
            ]
        finally:
            if should_close:
                conn.close()

    def list_incidents(
        self,
        severity: Optional[str] = None,
        review_status: Optional[str] = None,
        category: Optional[str] = None,
        agent_id: Optional[str] = None,
        call_id: Optional[str] = None,
    ) -> list[IncidentRecordSchema]:
        conn, should_close = self._get_connection()
        try:
            clauses: list[str] = []
            params: list[Any] = []
            if severity:
                clauses.append('severity = ?')
                params.append(severity)
            if review_status:
                clauses.append('review_status = ?')
                params.append(review_status)
            if category:
                clauses.append('violation_category = ?')
                params.append(category)
            if agent_id:
                clauses.append('agent_id = ?')
                params.append(agent_id)
            if call_id:
                clauses.append('call_id = ?')
                params.append(call_id)

            where_sql = f'WHERE {" AND ".join(clauses)}' if clauses else ''
            rows = conn.execute(
                f'SELECT payload_json FROM incidents {where_sql} ORDER BY detection_timestamp DESC, incident_id ASC',
                params,
            ).fetchall()
            return [
                IncidentRecordSchema.model_validate_json(r['payload_json'])
                for r in rows
            ]
        finally:
            if should_close:
                conn.close()

    def get_incident(self, incident_id: str) -> Optional[IncidentRecordSchema]:
        conn, should_close = self._get_connection()
        try:
            row = conn.execute(
                'SELECT payload_json FROM incidents WHERE incident_id = ?',
                (incident_id,),
            ).fetchone()
            if row is None:
                return None
            return IncidentRecordSchema.model_validate_json(row['payload_json'])
        finally:
            if should_close:
                conn.close()

    def update_incident_status(
        self,
        incident_id: str,
        review_status: ReviewStatus,
        actor: str,
        note: Optional[str] = None,
    ) -> Optional[IncidentRecordSchema]:
        with self._lock:
            conn, should_close = self._get_connection()
            try:
                conn.execute('BEGIN IMMEDIATE;')
                row = conn.execute(
                    'SELECT payload_json FROM incidents WHERE incident_id = ?',
                    (incident_id,),
                ).fetchone()
                if row is None:
                    conn.execute('ROLLBACK;')
                    return None

                existing = IncidentRecordSchema.model_validate_json(row['payload_json'])
                now_str = datetime.now(timezone.utc).isoformat()
                audit_entry = IncidentAuditEntrySchema(
                    timestamp=now_str,
                    actor=actor,
                    action=f'Updated review status to {review_status}',
                    note=note,
                )
                updated = existing.model_copy(
                    update={
                        'review_status': review_status,
                        'audit_trail': [*existing.audit_trail, audit_entry],
                    }
                )
                conn.execute(
                    'UPDATE incidents SET review_status = ?, payload_json = ? WHERE incident_id = ?',
                    (review_status, updated.model_dump_json(by_alias=True), incident_id),
                )
                conn.execute('COMMIT;')
                return updated
            except sqlite3.Error as exc:
                try:
                    conn.execute('ROLLBACK;')
                except sqlite3.Error:
                    pass
                raise RepositoryError(f'Failed to update incident status: {exc}') from exc
            finally:
                if should_close:
                    conn.close()

    @staticmethod
    def _cutoff_iso_for_range(date_range: str) -> Optional[str]:
        now_utc = datetime.now(timezone.utc)
        cutoff_dt: Optional[datetime] = None
        if date_range == '24h':
            cutoff_dt = now_utc - timedelta(hours=24)
        elif date_range == '7d':
            cutoff_dt = now_utc - timedelta(days=7)
        elif date_range == '30d':
            cutoff_dt = now_utc - timedelta(days=30)
        elif date_range == '90d':
            cutoff_dt = now_utc - timedelta(days=90)
        return cutoff_dt.isoformat() if cutoff_dt is not None else None

    def get_analytics_summary(self, date_range: str = 'all') -> dict[str, Any]:
        with self._lock:
            conn, should_close = self._get_connection()
            try:
                cutoff_iso = self._cutoff_iso_for_range(date_range)

                if cutoff_iso is not None:
                    run_rows = conn.execute(
                        """
                        SELECT call_id, policy_version, payload_json, created_at
                        FROM evaluation_runs
                        WHERE created_at >= ?
                        ORDER BY created_at DESC, call_id ASC
                        """,
                        (cutoff_iso,),
                    ).fetchall()
                    finding_rows = conn.execute(
                        """
                        SELECT f.call_id, f.policy_version, f.severity, f.category
                        FROM findings f
                        INNER JOIN evaluation_runs er
                            ON f.call_id = er.call_id AND f.policy_version = er.policy_version
                        WHERE er.created_at >= ?
                        """,
                        (cutoff_iso,),
                    ).fetchall()
                    incident_rows = conn.execute(
                        """
                        SELECT i.incident_id, i.call_id, i.policy_id, i.policy_name,
                               i.violation_category, i.severity, i.review_status,
                               i.detection_timestamp, i.agent_id
                        FROM incidents i
                        INNER JOIN evaluation_runs er
                            ON i.call_id = er.call_id AND i.policy_version = er.policy_version
                        WHERE er.created_at >= ?
                        ORDER BY i.detection_timestamp DESC, i.incident_id ASC
                        """,
                        (cutoff_iso,),
                    ).fetchall()
                else:
                    run_rows = conn.execute(
                        """
                        SELECT call_id, policy_version, payload_json, created_at
                        FROM evaluation_runs
                        ORDER BY created_at DESC, call_id ASC
                        """
                    ).fetchall()
                    finding_rows = conn.execute(
                        'SELECT call_id, policy_version, severity, category FROM findings'
                    ).fetchall()
                    incident_rows = conn.execute(
                        """
                        SELECT incident_id, call_id, policy_id, policy_name,
                               violation_category, severity, review_status,
                               detection_timestamp, agent_id
                        FROM incidents
                        ORDER BY detection_timestamp DESC, incident_id ASC
                        """
                    ).fetchall()

                findings_by_run: dict[tuple[str, str], int] = defaultdict(int)
                sev_counts: dict[str, int] = defaultdict(int)
                cat_counts: dict[str, int] = defaultdict(int)
                for fr in finding_rows:
                    findings_by_run[(fr['call_id'], fr['policy_version'])] += 1
                    sev_counts[fr['severity']] += 1
                    cat_counts[fr['category'] or 'Uncategorized'] += 1

                total_evaluations = len(run_rows)
                unique_calls: dict[str, str] = {}
                compliant_evaluations = 0
                buckets: dict[str, dict[str, Any]] = {}
                recent_evaluations: list[dict[str, Any]] = []

                for idx, rr in enumerate(run_rows):
                    payload = json.loads(rr['payload_json'])
                    status = payload.get('complianceStatus', 'Compliant')
                    call_id = rr['call_id']
                    pol_ver = rr['policy_version']
                    created_at = rr['created_at']
                    run_findings_count = findings_by_run.get((call_id, pol_ver), 0)

                    if call_id not in unique_calls:
                        unique_calls[call_id] = status
                    if status == 'Compliant':
                        compliant_evaluations += 1

                    if idx < 5:
                        recent_evaluations.append(
                            {
                                'callId': call_id,
                                'agentId': payload.get('agentId', ''),
                                'agentName': payload.get('agentName', ''),
                                'workflow': payload.get('workflow', ''),
                                'complianceStatus': status,
                                'overallSeverity': payload.get('overallSeverity', 'none'),
                                'findingsCount': run_findings_count,
                                'policyVersion': pol_ver,
                                'evaluatedAt': created_at,
                            }
                        )

                    dt = datetime.fromisoformat(created_at)
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    else:
                        dt = dt.astimezone(timezone.utc)

                    if date_range == '24h':
                        bucket_key = dt.strftime('%Y-%m-%d %H:00')
                        bucket_label = dt.strftime('%H:00 UTC')
                    else:
                        bucket_key = dt.strftime('%Y-%m-%d')
                        bucket_label = dt.strftime('%b %d')

                    if bucket_key not in buckets:
                        buckets[bucket_key] = {
                            'bucket': bucket_key,
                            'label': bucket_label,
                            'evaluations': 0,
                            'findings': 0,
                        }
                    buckets[bucket_key]['evaluations'] += 1
                    buckets[bucket_key]['findings'] += run_findings_count

                total_convs = len(unique_calls)
                compliant_convs = sum(1 for st in unique_calls.values() if st == 'Compliant')
                flagged_convs = total_convs - compliant_convs

                status_counts: dict[str, int] = defaultdict(int)
                critical_incidents = 0
                open_incidents = 0
                recent_incidents: list[dict[str, Any]] = []

                for idx, ir in enumerate(incident_rows):
                    status_counts[ir['review_status']] += 1
                    if ir['severity'] == 'critical':
                        critical_incidents += 1
                    if ir['review_status'] == 'Open':
                        open_incidents += 1
                    if idx < 5:
                        recent_incidents.append(
                            {
                                'incidentId': ir['incident_id'],
                                'callId': ir['call_id'],
                                'policyId': ir['policy_id'],
                                'policyName': ir['policy_name'],
                                'violationCategory': ir['violation_category'],
                                'severity': ir['severity'],
                                'reviewStatus': ir['review_status'],
                                'detectionTimestamp': ir['detection_timestamp'],
                                'agentId': ir['agent_id'],
                            }
                        )

                compliance_rate: Optional[float] = (
                    round((compliant_evaluations / total_evaluations) * 100.0, 2)
                    if total_evaluations > 0
                    else None
                )

                ordered_cats = dict(
                    sorted(cat_counts.items(), key=lambda kv: (-kv[1], kv[0]))
                )
                time_series = [buckets[k] for k in sorted(buckets.keys())]

                return {
                    'dateRange': date_range,
                    'totalEvaluations': total_evaluations,
                    'totalConversations': total_convs,
                    'compliantConversations': compliant_convs,
                    'flaggedConversations': flagged_convs,
                    'totalFindings': len(finding_rows),
                    'totalIncidents': len(incident_rows),
                    'openIncidents': open_incidents,
                    'criticalIncidents': critical_incidents,
                    'complianceRate': compliance_rate,
                    'complianceRateDefinition': (
                        'Percentage of evaluations with zero policy findings: '
                        '(Compliant Evaluations / Total Evaluations) * 100.'
                    ),
                    'severityBreakdown': dict(sorted(sev_counts.items())),
                    'categoryBreakdown': ordered_cats,
                    'incidentStatusBreakdown': dict(sorted(status_counts.items())),
                    'timeSeries': time_series,
                    'recentEvaluations': recent_evaluations,
                    'recentIncidents': recent_incidents,
                    'evaluationPrecision': None,
                    'evaluationRecall': None,
                    'evaluationMetricsNote': (
                        'Unavailable until human-annotated ground-truth evaluation '
                        'labels are supplied.'
                    ),
                }
            finally:
                if should_close:
                    conn.close()

    def get_analytics_series(
        self,
        date_range: str = 'all',
        x_axis: str = 'time',
        y_axis: str = 'violations',
        policy_labels: Optional[dict[str, str]] = None,
    ) -> dict[str, Any]:
        """Aggregate persisted metrics across selectable X and Y dimensions."""
        x_titles = {
            'time': 'Date / Time',
            'category': 'Policy Category',
            'severity': 'Severity',
            'policy': 'Policy Rule',
        }
        y_titles = {
            'violations': 'Violation Count',
            'conversations': 'Conversation Count',
            'incidents': 'Incident Count',
            'complianceRate': 'Compliance Rate (%)',
        }

        if x_axis != 'time' and y_axis == 'complianceRate':
            return {
                'dateRange': date_range,
                'xAxis': x_axis,
                'yAxis': y_axis,
                'xLabel': x_titles.get(x_axis, x_axis),
                'yLabel': y_titles.get(y_axis, y_axis),
                'yUnit': '%',
                'title': f'{y_titles[y_axis]} by {x_titles[x_axis]}',
                'supported': False,
                'reason': (
                    'Compliance rate measures violation-free conversations over time '
                    'and cannot be aggregated per violation category, severity, or rule.'
                ),
                'points': [],
            }

        with self._lock:
            conn, should_close = self._get_connection()
            try:
                cutoff_iso = self._cutoff_iso_for_range(date_range)
                if cutoff_iso is not None:
                    run_rows = conn.execute(
                        """
                        SELECT call_id, policy_version, payload_json, created_at
                        FROM evaluation_runs
                        WHERE created_at >= ?
                        ORDER BY created_at ASC, call_id ASC
                        """,
                        (cutoff_iso,),
                    ).fetchall()
                    finding_rows = conn.execute(
                        """
                        SELECT f.call_id, f.policy_version, f.policy_or_invariant_id,
                               f.severity, f.category, er.created_at AS run_created_at
                        FROM findings f
                        INNER JOIN evaluation_runs er
                            ON f.call_id = er.call_id AND f.policy_version = er.policy_version
                        WHERE er.created_at >= ?
                        """,
                        (cutoff_iso,),
                    ).fetchall()
                    incident_rows = conn.execute(
                        """
                        SELECT i.incident_id, i.call_id, i.policy_id, i.policy_name,
                               i.violation_category, i.severity, i.review_status,
                               f.policy_or_invariant_id AS invariant_id,
                               er.created_at AS run_created_at
                        FROM incidents i
                        INNER JOIN evaluation_runs er
                            ON i.call_id = er.call_id AND i.policy_version = er.policy_version
                        LEFT JOIN findings f
                            ON i.finding_id = f.finding_id AND i.policy_version = f.policy_version
                        WHERE er.created_at >= ?
                        """,
                        (cutoff_iso,),
                    ).fetchall()
                else:
                    run_rows = conn.execute(
                        """
                        SELECT call_id, policy_version, payload_json, created_at
                        FROM evaluation_runs
                        ORDER BY created_at ASC, call_id ASC
                        """
                    ).fetchall()
                    finding_rows = conn.execute(
                        """
                        SELECT f.call_id, f.policy_version, f.policy_or_invariant_id,
                               f.severity, f.category, er.created_at AS run_created_at
                        FROM findings f
                        INNER JOIN evaluation_runs er
                            ON f.call_id = er.call_id AND f.policy_version = er.policy_version
                        """
                    ).fetchall()
                    incident_rows = conn.execute(
                        """
                        SELECT i.incident_id, i.call_id, i.policy_id, i.policy_name,
                               i.violation_category, i.severity, i.review_status,
                               f.policy_or_invariant_id AS invariant_id,
                               er.created_at AS run_created_at
                        FROM incidents i
                        INNER JOIN evaluation_runs er
                            ON i.call_id = er.call_id AND i.policy_version = er.policy_version
                        LEFT JOIN findings f
                            ON i.finding_id = f.finding_id AND i.policy_version = f.policy_version
                        """
                    ).fetchall()

                def _bucket_for_iso(created_at: str) -> tuple[str, str]:
                    dt = datetime.fromisoformat(created_at)
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    else:
                        dt = dt.astimezone(timezone.utc)
                    if date_range == '24h':
                        return dt.strftime('%Y-%m-%d %H:00'), dt.strftime('%H:00 UTC')
                    return dt.strftime('%Y-%m-%d'), dt.strftime('%b %d')

                points: list[dict[str, Any]] = []

                if x_axis == 'time':
                    buckets: dict[str, dict[str, Any]] = {}
                    for rr in run_rows:
                        b_key, b_label = _bucket_for_iso(rr['created_at'])
                        if b_key not in buckets:
                            buckets[b_key] = {
                                'key': b_key,
                                'label': b_label,
                                'calls': {},
                                'violations': 0,
                                'incidents': 0,
                            }
                        payload = json.loads(rr['payload_json'])
                        status = payload.get('complianceStatus', 'Compliant')
                        buckets[b_key]['calls'][rr['call_id']] = status

                    for fr in finding_rows:
                        b_key, _ = _bucket_for_iso(fr['run_created_at'])
                        if b_key in buckets:
                            buckets[b_key]['violations'] += 1

                    for ir in incident_rows:
                        b_key, _ = _bucket_for_iso(ir['run_created_at'])
                        if b_key in buckets:
                            buckets[b_key]['incidents'] += 1

                    for b_key in sorted(buckets.keys()):
                        b = buckets[b_key]
                        convs = len(b['calls'])
                        compliant_convs = sum(
                            1 for st in b['calls'].values() if st == 'Compliant'
                        )
                        viol_count = b['violations']
                        inc_count = b['incidents']
                        if y_axis == 'conversations':
                            val: float = float(convs)
                        elif y_axis == 'incidents':
                            val = float(inc_count)
                        elif y_axis == 'complianceRate':
                            val = (
                                round((compliant_convs / convs) * 100.0, 1)
                                if convs > 0
                                else 0.0
                            )
                        else:
                            val = float(viol_count)

                        points.append(
                            {
                                'key': b['key'],
                                'label': b['label'],
                                'value': val,
                                'violationsCount': viol_count,
                                'conversationsCount': convs,
                                'incidentsCount': inc_count,
                            }
                        )
                else:
                    groups: dict[str, dict[str, Any]] = {}

                    def _ensure_group(g_key: str, g_label: str) -> dict[str, Any]:
                        if g_key not in groups:
                            groups[g_key] = {
                                'key': g_key,
                                'label': g_label,
                                'calls': set(),
                                'violations': 0,
                                'incidents': 0,
                            }
                        return groups[g_key]

                    if x_axis == 'severity' and (finding_rows or incident_rows):
                        for sev_key, sev_label in (
                            ('critical', 'Critical'),
                            ('high', 'High'),
                            ('medium', 'Medium'),
                            ('low', 'Low'),
                        ):
                            _ensure_group(sev_key, sev_label)

                    for fr in finding_rows:
                        if x_axis == 'category':
                            gk = fr['category'] or 'Uncategorized'
                            gl = gk
                        elif x_axis == 'severity':
                            gk = fr['severity']
                            gl = gk.capitalize()
                        else:
                            gk = fr['policy_or_invariant_id']
                            gl = (
                                policy_labels.get(gk, gk)
                                if policy_labels
                                else gk
                            )
                        grp = _ensure_group(gk, gl)
                        grp['violations'] += 1
                        grp['calls'].add(fr['call_id'])

                    for ir in incident_rows:
                        if x_axis == 'category':
                            gk = ir['violation_category']
                            gl = gk
                        elif x_axis == 'severity':
                            gk = ir['severity']
                            gl = gk.capitalize()
                        else:
                            gk = ir['invariant_id'] or ir['policy_id']
                            gl = (
                                policy_labels.get(gk, ir['policy_name'])
                                if policy_labels
                                else ir['policy_name']
                            )
                        grp = _ensure_group(gk, gl)
                        grp['incidents'] += 1
                        grp['calls'].add(ir['call_id'])

                    if x_axis == 'severity':
                        ordered_keys = [
                            k for k in ('critical', 'high', 'medium', 'low') if k in groups
                        ]
                    else:
                        ordered_keys = sorted(
                            groups.keys(),
                            key=lambda k: (
                                -groups[k]['violations'],
                                -groups[k]['incidents'],
                                groups[k]['label'],
                            ),
                        )

                    for gk in ordered_keys:
                        g = groups[gk]
                        convs = len(g['calls'])
                        viol_count = g['violations']
                        inc_count = g['incidents']
                        if y_axis == 'conversations':
                            val = float(convs)
                        elif y_axis == 'incidents':
                            val = float(inc_count)
                        else:
                            val = float(viol_count)
                        points.append(
                            {
                                'key': g['key'],
                                'label': g['label'],
                                'value': val,
                                'violationsCount': viol_count,
                                'conversationsCount': convs,
                                'incidentsCount': inc_count,
                            }
                        )

                return {
                    'dateRange': date_range,
                    'xAxis': x_axis,
                    'yAxis': y_axis,
                    'xLabel': x_titles[x_axis],
                    'yLabel': y_titles[y_axis],
                    'yUnit': '%' if y_axis == 'complianceRate' else 'count',
                    'title': f'{y_titles[y_axis]} by {x_titles[x_axis]}',
                    'supported': True,
                    'reason': None,
                    'points': points,
                }
            finally:
                if should_close:
                    conn.close()
