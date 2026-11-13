from __future__ import annotations
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorGridFSBucket
import os
import certifi
import logging
from dotenv import load_dotenv
from datetime import datetime, timezone, timedelta
from typing import Optional
# Setup production logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("db_service")

# Load from repo root `.env`, but fall back to backend/.env if present.
root_env = os.path.join(os.path.dirname(os.path.dirname(__file__)), '.env')
backend_env = os.path.join(os.path.dirname(__file__), '.env')
if os.path.exists(root_env):
    load_dotenv(root_env)
elif os.path.exists(backend_env):
    load_dotenv(backend_env)
else:
    # Last resort: let python-dotenv attempt to find a .env in cwd or parent paths
    load_dotenv()

class DatabaseManager:
    """
    Production-Grade Database Manager.
    Renamed instance to 'db' for compatibility.
    """
    def __init__(self):
        self.url = os.getenv("MONGO_URL")
        self.db_name = os.getenv("DB_NAME", "studlyf_db")
        
        if not self.url:
            raise RuntimeError("MONGO_URL is not set. Refusing to start without a real database connection.")
            
        try:
            self.client = AsyncIOMotorClient(
                self.url,
                serverSelectionTimeoutMS=5000,
                tlsCAFile=certifi.where() if self.url.lower().startswith("mongodb+srv://") else None
            )
            self.db = self.client[self.db_name]
        except Exception as e:
            logger.error(f"Failed to initialize Motor Client: {e}")
            self.client = None
            self.db = None

    async def _ensure_connected(self):
        """Test connection on startup."""
        if self.client is not None:
            try:
                # Test connection
                await self.client.admin.command('ping')
                logger.info(f"Connected to MongoDB: {self.db_name}")
            except Exception as e:
                err_str = str(e).lower()
                # Retry with direct connection if SRV DNS resolution fails
                if "dns" in err_str or "resolution" in err_str or "srv" in err_str:
                    logger.warning("DNS resolution failed, retrying with direct connection...")
                    direct_url = self.url.replace("mongodb+srv://", "mongodb://")
                    if "?" in direct_url:
                        direct_url += "&directConnection=true&ssl=true"
                    else:
                        direct_url += "?directConnection=true&ssl=true"
                    try:
                        self.client = AsyncIOMotorClient(
                            direct_url,
                            serverSelectionTimeoutMS=15000,
                            tlsCAFile=certifi.where()
                        )
                        self.db = self.client[self.db_name]
                        await self.client.admin.command('ping')
                        logger.info(f"Connected to MongoDB via direct connection: {self.db_name}")
                        return
                    except Exception as e2:
                        logger.error(f"Direct connection also failed: {e2}")
                        self.client = None
                        self.db = None
                        raise RuntimeError("Database connection failed") from e2
                logger.error(f"Database Connection Failed: {e}")
                self.client = None
                self.db = None
                raise RuntimeError("Database connection failed") from e

    async def connect(self):
        """Verify connectivity and run health checks."""
        await self._ensure_connected()
        # On Vercel every cold start runs this; the indexes already exist, so skip the slow round trips
        if self.db is not None and not os.environ.get("VERCEL"):
            try:
                # Initialize core indexes
                await self.ensure_indexes()
                logger.info("Database connected and indexes ensured")
            except Exception as e:
                logger.warning(f"Index creation warning: {e}")

    async def disconnect(self):
        """Graceful shutdown."""
        if self.client:
            self.client.close()
            logger.info("MongoDB connection closed.")

    async def _index(self, collection, keys, **kwargs):
        """Create one index; log and continue on failure (e.g. existing duplicates)."""
        try:
            await collection.create_index(keys, **kwargs)
        except Exception as e:
            logger.warning(f"Index {collection.name} {keys} not created: {e}")

    async def ensure_indexes(self):
        """Enforces performance and data integrity for production scale (1M+ records)."""
        if self.db is None:
            return
        try:
            # Report (never delete) duplicate institutions; the unique indexes below fail and are
            # logged until someone resolves the duplicates by hand.
            for field in ["name", "institution_id", "email"]:
                try:
                    pipeline = [
                        {"$match": {field: {"$ne": None}}},
                        {"$group": {"_id": f"${field}", "ids": {"$push": "$_id"}, "count": {"$sum": 1}}},
                        {"$match": {"count": {"$gt": 1}}}
                    ]
                    async for doc in self.db.institutions.aggregate(pipeline):
                        logger.warning(f"Duplicate institutions for {field} '{doc['_id']}': {doc['ids']} (not deleted)")
                except Exception as clean_err:
                    logger.error(f"Duplicate institution check for {field} failed: {clean_err}")

            # ── Users ──
            await self._index(self.db.users, "user_id", unique=True)
            await self._index(self.db.users, "email", unique=True)
            
            # ── User Profiles ──
            await self._index(self.db.user_profiles, "user_id", unique=True)
            
            # ── Event Registrations ──
            await self._index(self.db.registrations, [("event_id", 1), ("user_id", 1)], unique=True)
            await self._index(self.db.registrations, [("event_id", 1), ("status", 1)])
            
            # ── Institutions ──
            await self._index(self.db.institutions, "name", unique=True)
            await self._index(self.db.institutions, "institution_id", unique=True)
            await self._index(self.db.institutions, "email", unique=True, sparse=True)
            
            # ── Events (supports institution dashboard queries) ──
            try:
                await self.db.events.drop_index("event_id_1")
            except:
                pass
            await self._index(self.db.events, "event_id", unique=True, sparse=True)
            await self._index(self.db.events, [("institution_id", 1), ("status", 1)])
            await self._index(self.db.events, [("institution_id", 1), ("created_at", -1)])
            await self._index(self.db.events, "status")
            
            # ── Participants (critical for 1M+ scale: event+user lookup, stage filtering) ──
            await self._index(self.db.participants, 
                [("event_id", 1), ("user_id", 1)], unique=True
            )
            await self._index(self.db.participants, "event_id")
            await self._index(self.db.participants, "team_id")
            await self._index(self.db.participants, 
                [("institution_id", 1), ("event_id", 1)]
            )
            await self._index(self.db.participants, 
                [("event_id", 1), ("current_stage", 1)])
            await self._index(self.db.participants, 
                [("event_id", 1), ("status", 1)])
            await self._index(self.db.participants, 
                [("user_id", 1), ("event_id", 1)])
            
            # ── Quizzes ──
            await self._index(self.db.quizzes, [("event_id", 1)])

            # ── Teams ──
            await self._index(self.db.teams, [("event_id", 1), ("team_name", 1)], unique=True)
            await self._index(self.db.teams, [("event_id", 1)])
            await self._index(self.db.teams, "team_leader_id")
            await self._index(self.db.teams, [("invite_code", 1)], sparse=True, unique=True)
            
            # ── Submissions (stage-level lookups) ──
            # One submission per user / per team per stage. Partial (not sparse) so documents whose
            # team_id or user_id is null don't collide: a sparse compound index still indexes nulls,
            # which made every second team-less submission in a stage fail.
            for _field in ("user_id", "team_id"):
                _name = f"event_id_1_stage_id_1_{_field}_1"
                try:
                    _info = (await self.db.submission_data.index_information()).get(_name)
                    if _info and "partialFilterExpression" not in _info:
                        await self.db.submission_data.drop_index(_name)
                except Exception as _e:
                    logger.warning(f"Could not replace index {_name}: {_e}")
                await self._index(self.db.submission_data,
                    [("event_id", 1), ("stage_id", 1), (_field, 1)],
                    unique=True, name=_name,
                    partialFilterExpression={_field: {"$type": "string"}},
                )
            await self._index(self.db.submission_data, [("event_id", 1), ("stage_id", 1)])
            
            # ── Submissions & Scores Indexes ──
            await self._index(self.db.submissions, "event_id")
            await self._index(self.db.submissions, [("event_id", 1), ("status", 1)])
            await self._index(self.db.scores, "event_id")
            await self._index(self.db.scores, "submission_id")
            await self._index(self.db.scores, [("event_id", 1), ("submission_id", 1)])
            await self._index(self.db.scores, [("event_id", 1), ("team_id", 1)])
            await self._index(self.db.scores, [("event_id", 1), ("stage_id", 1)])
            
            # ── Hot paths of the hackathon flow ──
            await self._index(self.db.email_verifications, "token")
            await self._index(self.db.email_verifications, "email")
            await self._index(self.db.registrations, [("event_id", 1), ("registered_at", -1)])
            await self._index(self.db.teams, "invites.code")
            await self._index(self.db.teams, [("event_id", 1), ("members.user_id", 1)])
            await self._index(self.db.submission_data, "assigned_judges.judge_id")
            await self._index(self.db.submission_data, "assigned_judge_emails")
            await self._index(self.db.scores, [("submission_id", 1), ("judge_id", 1)])
            await self._index(self.db.judges, "email")
            await self._index(self.db.judges, [("event_id", 1), ("email", 1)])
            await self._index(self.db.judges, "invitation_token")
            await self._index(self.db.event_certificates, "certificate_id")
            await self._index(self.db.certificates, "certificate_id")
            await self._index(self.db.results, "event_id")
            await self._index(self.db.institution_media, [("institution_id", 1), ("asset", 1)], unique=True)
            await self._index(self.db["stage_files.files"], "metadata.key")

            # ── Notifications ──
            await self._index(self.db.notifications, [("user_id", 1), ("is_read", 1)])
            await self._index(self.db.notifications, [("event_id", 1)])
            
            # ── Email Templates ──
            await self._index(self.db.email_templates, [("event_id", 1), ("type", 1)])
            await self._index(self.db.email_templates, [("institution_id", 1), ("type", 1)])
            
            # ── Leaderboard ──
            await self._index(self.db.leaderboard, [("event_id", 1), ("score", -1)])
            # Compound index for sorted leaderboard queries (filter by event, sort by rank)
            await self._index(self.db.leaderboard, [("event_id", 1), ("rank", 1)])
            
            # ── Opportunities (student-facing dashboard) ──
            await self._index(self.db.opportunities, [("institution_id", 1), ("status", 1)])
            await self._index(self.db.opportunities, "status")
            await self._index(self.db.opportunities, "createdBy")
            await self._index(self.db.opportunities, "event_link_id")
            await self._index(self.db.opportunities, [("status", 1), ("createdAt", -1)])
            
            # ── Opportunity Applications ──
            await self._index(self.db.opportunity_applications, "opportunity_id")
            await self._index(self.db.opportunity_applications, "user_id")
            await self._index(self.db.opportunity_applications, [("opportunity_id", 1), ("user_id", 1)])
            
            # ── Saved Opportunities ──
            await self._index(self.db.saved_opportunities, [("user_id", 1), ("opportunity_id", 1)], unique=True)
            
            # ── Messages ──
            await self._index(self.db.messages, [("user_id", 1), ("is_read", 1)])
            await self._index(self.db.messages, [("event_id", 1)])
            
            # ── Reports ──
            await self._index(self.db.reports, [("event_id", 1), ("type", 1)])
            await self._index(self.db.reports, [("institution_id", 1), ("type", 1)])
            
            # ── Event Certificates (duplicate prevention) ──
            try:
                # Remove duplicate event_certificates before creating unique index
                pipeline = [
                    {"$group": {
                        "_id": {"event_id": "$event_id", "user_id": "$user_id", "achievement_key": "$achievement_key"},
                        "ids": {"$push": "$_id"},
                        "count": {"$sum": 1}
                    }},
                    {"$match": {"count": {"$gt": 1}}}
                ]
                async for doc in self.db.event_certificates.aggregate(pipeline):
                    logger.warning(f"Duplicate event certificates for {doc['_id']}: {doc['ids']} (not deleted)")
            except Exception as clean_err:
                logger.warning(f"Event certificate duplicate cleanup: {clean_err}")
            try:
                await self.db.event_certificates.drop_index("event_id_1_user_id_1_achievement_key_1")
            except:
                pass
            await self._index(self.db.event_certificates, 
                [("event_id", 1), ("user_id", 1), ("achievement_key", 1)],
                unique=True,
                background=True
            )
            await self._index(self.db.event_certificates, [("institution_id", 1)])
            await self._index(self.db.event_certificates, [("event_id", 1)])
            
            # ── Achievements ──
            await self._index(self.db.achievements, [("user_id", 1), ("type", 1)])
            await self._index(self.db.achievements, [("event_id", 1), ("type", 1)])
            
            # ── Badges ──
            await self._index(self.db.badges, [("user_id", 1), ("type", 1)])
            await self._index(self.db.badges, [("event_id", 1), ("type", 1)])
            
            # ── Opportunity Emails Log ──
            await self._index(self.db.opportunity_emails_log, [("user_id", 1), ("event_id", 1)])
            await self._index(self.db.opportunity_emails_log, [("event_id", 1)])
            
            # ── Gamification & Simulations ──
            await self._index(self.db.job_simulations, [("user_id", 1), ("event_id", 1)])
            await self._index(self.db.badges, [("user_id", 1), ("type", 1)])
            
            # ── Email Queue & Delivery Logs ──
            await self._index(self.db.email_queue, [("status", 1), ("attempts", 1)])
            await self._index(self.db.email_queue, "idempotency_key", sparse=True)
            await self._index(self.db.email_delivery_logs, [("recipient", 1), ("status", 1)])
            await self._index(self.db.email_delivery_logs, "created_at", expireAfterSeconds=90*24*60*60)
            # ── Learner Profiles (eligibility checks) ──
            await self._index(self.db.learner_profiles, "user_id", unique=True)

            # ── Announcements & Audit ──
            await self._index(self.db.announcements, [("event_id", 1), ("created_at", -1)])
            await self._index(self.db.announcement_audit, [("announcement_id", 1), ("recipient", 1)])

            # ── Opportunity Reviews (Performance) ──
            await self._index(self.db.opportunity_reviews, "opportunity_id")
            await self._index(self.db.opportunity_reviews, [("opportunity_id", 1), ("created_at", -1)])

            # ── Hackathon Management (Problem Statements & Team Selection) ──
            await self._index(self.db.hackathon_problems, [("institution_id", 1), ("status", 1)])
            await self._index(self.db.hackathon_problems, "problem_id", unique=True)
            await self._index(self.db.hackathon_selections, [("institution_id", 1)])
            await self._index(self.db.hackathon_selections, [("event_id", 1)])
            await self._index(self.db.hackathon_submissions, [("hackathonId", 1)])
            await self._index(self.db.hackathon_submissions, [("event_id", 1)])
            await self._index(self.db.hackathon_submissions, [("submittedBy", 1)])
            await self._index(self.db.hackathon_submissions, [("teamId", 1)])
            
            # ── Hackathon Event Config (Critical for Plan Rules N+1) ──
            await self._index(self.db.hackathon_event_config, [("institution_id", 1), ("key", 1)])
            
            logger.info("All production indexes ensured successfully")
        except Exception as e:
            logger.warning(f"Index creation warning: {e}")

    def __getitem__(self, collection_name: str):
        """Allows db['collection'] access with lazy connection."""
        if self.db is None:
            raise RuntimeError("Database is not connected")
        return self.db[collection_name]

    def __getattr__(self, name: str):
        """Allows db.collection access."""
        return self.__getitem__(name)

# --- Global Instance renamed to 'db' as requested ---
db = DatabaseManager()

# ─── COLLECTION REGISTRY ──────────────────────────────────────────────────────
# Academic Core
courses_col = db["courses"]
modules_col = db["modules"]
theories_col = db["theories"]
videos_col = db["videos"]
quizzes_col = db["quizzes"]
projects_col = db["projects"]
progress_col = db["progress"]

# Marketplace & Identity
cart_col = db["cart"]
enrollments_col = db["enrollments"]
users_col = db["users"]
user_profiles_col = db["user_profiles"]
registrations_col = db["registrations"]
resumes_col = db["resumes"]
certificates_col = db["certificates"]
event_certificates_col = db["event_certificates"]
certificate_jobs_col = db["certificate_jobs"]

# Career & Operations
interviews_col = db["interviews"]
mentors_col = db["mentors"]
companies_col = db["companies"]
skill_assessments_col = db["skill_assessments"]
ads_col = db["advertisements"]
payments_col = db["payments"]
audit_logs_col = db["audit_logs"]
reports_col = db["reports"]

# System Deconstruction Lab (SDL)
sdl_projects_col = db["sdl_projects"]
sdl_members_col = db["sdl_project_members"]
sdl_tasks_col = db["sdl_tasks"]
sdl_comments_col = db["sdl_comments"]
sdl_join_requests_col = db["sdl_join_requests"]

# Institution Dashboard Ecosystem (High-End Modular Architecture)
institutions_col = db["institutions"]
events_col = db["events"]
faqs_col = db["event_faqs"]
rounds_col = db["rounds"]                # Dynamic Phases (Assessment, Submission, etc.)
form_fields_col = db["form_fields"]      # Form Builder Layer
participants_col = db["participants"]
teams_col = db["teams"]
submissions_col = db["submissions"]
submission_data_col = db["submission_data"] # Flexibility Layer (Key-Value for PPT, GitHub)
judges_col = db["judges"]
scores_col = db["scores"]
evaluation_criteria_col = db["evaluation_criteria"] # Evaluation System
rubrics_col = db["rubrics"]             # Hackathon Rubrics
submission_scores_col = db["submission_scores"] # Detailed rubric scores
notifications_col = db["notifications"]
messages_col = db["messages"]
hackathon_submissions_col = db["hackathon_submissions"]
leaderboard_col = db["leaderboard"]
results_col = db["results"]
event_judges_col = db["event_judges"]
workflow_states_col = db["workflow_states"] # State Machine (Applied, Shortlisted, etc.)
achievements_col = db["achievements"]

# Career & Recruitment (High-Fidelity Tracking)
jobs_col = db["jobs"]
internships_col = db["internships"]
applications_col = db["applications"] # Tracks Selections, Rejections, and Status
opportunities_col = db["opportunities"]
opportunity_applications_col = db["opportunity_applications"]
opportunity_reviews_col = db["opportunity_reviews"]
saved_opportunities_col = db["saved_opportunities"]

# Career Assessment & Goals
career_assessments_col = db["career_assessments"]
career_goals_col = db["career_goals"]
assessment_questions_col = db["assessment_questions"]
career_assessment_templates_col = db["career_assessment_templates"]
skill_assessments_col = db.skill_assessments
# Content & Community
blogs_col = db["blogs"]
learning_tracks_col = db["learning_tracks"]

# Company & Partner Ecosystem
company_questions_col = db["company_questions"]
partners_col = db["partners"]
partner_talent_pool_col = db["partner_talent_pool"]

# Gamification & Simulations
job_simulations_col = db["job_simulations"]
badges_col = db["badges"]

# Email Templates (admin-configurable, event or institution level)
email_templates_col = db["email_templates"]
opportunity_emails_log_col = db["opportunity_emails_log"]
email_queue_col = db["email_queue"]
email_delivery_logs_col = db["email_delivery_logs"]
gd_topics_col = db["gd_topics"]
gamification_col = db["gamification"]
user_gamification_col = db["user_gamification"]
user_stats_col = db["user_stats"]

# Announcements (institution / event level announcement jobs)
announcements_col = db["announcements"]
# Per-recipient audit for announcement enqueues and status
announcement_audit_col = db["announcement_audit"]

# Hackathon Management (Problem Statements & Team Selection)
hackathon_problems_col = db["hackathon_problems"]
hackathon_selections_col = db["hackathon_selections"]
hackathon_event_config_col = db["hackathon_event_config"]
# Institution Event Packages (dynamic event-package feature)
institution_event_packages_col = db["institution_event_packages"]

# Avatar Management
avatars_col = db["avatars"]

# Certificate Management
cert_templates_col = db["cert_templates"]

# ─── GRIDFS BUCKET (persistent file storage, survives Render restarts) ────────
# Usage: await gridfs_bucket.upload_from_stream(filename, data) → ObjectId
#        await gridfs_bucket.open_download_stream(file_id) → stream
def _get_gridfs_bucket():
    """Lazy GridFS bucket — only created once db.db is available."""
    if db.db is not None:
        try:
            return AsyncIOMotorGridFSBucket(db.db, bucket_name="stage_files")
        except Exception as e:
            logger.error(f"Failed to create GridFS bucket: {e}")
            return None
    return None

# Remove global initialization - will be created lazily when needed
gridfs_bucket = None

# Team invite acceptances (audit trail for invite lifecycle)
team_invite_acceptances_col = db["team_invite_acceptances"]

# Community Projects (Reddit + Product Hunt style)
community_posts_col = db["community_posts"]
community_votes_col = db["community_votes"]
community_comments_col = db["community_comments"]
community_saves_col = db["community_saves"]

# Course Projects (upload + evaluate)
course_submissions_col = db["course_submissions"]
course_evaluations_col = db["course_evaluations"]
course_rubrics_col = db["course_rubrics"]

IST = timezone(timedelta(hours=5, minutes=30))

def parse_dt_ist(value) -> Optional[datetime]:
    """Parse a datetime value, treating naive datetimes as IST (Asia/Kolkata)."""
    if isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            if parsed.tzinfo:
                return parsed
            return parsed.replace(tzinfo=IST)
        except Exception:
            return None
    if isinstance(value, datetime):
        if value.tzinfo:
            return value
        return value.replace(tzinfo=IST)
    return None
