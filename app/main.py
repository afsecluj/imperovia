from __future__ import annotations
import json
import sqlite3
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "hotel_app.db"
HOTELS_PATH = BASE_DIR / "data" / "hotels.json"

app = FastAPI(title="EuroStay API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db() -> None:
    conn = get_conn()
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('admin','client'))
        )
    """)
    cur.execute("""
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            hotel_id TEXT NOT NULL,
            hotel_name TEXT NOT NULL,
            city TEXT NOT NULL,
            check_in TEXT NOT NULL,
            check_out TEXT NOT NULL,
            guests INTEGER NOT NULL,
            nights INTEGER NOT NULL,
            total_ron INTEGER NOT NULL
        )
    """)
    cur.execute("""
        CREATE TABLE IF NOT EXISTS reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            hotel_id TEXT NOT NULL,
            user_id INTEGER NOT NULL,
            user_name TEXT NOT NULL,
            rating INTEGER NOT NULL,
            comment TEXT NOT NULL
        )
    """)
    conn.commit()
    conn.close()

@app.on_event("startup")
def startup() -> None:
    init_db()

def read_hotels() -> list[dict[str, Any]]:
    return json.loads(HOTELS_PATH.read_text(encoding="utf-8"))

class RegisterPayload(BaseModel):
    name: str
    email: str
    password: str
    role: str = "client"

class LoginPayload(BaseModel):
    email: str
    password: str

class BookingPayload(BaseModel):
    user_id: int
    hotel_id: str
    hotel_name: str
    city: str
    check_in: str
    check_out: str
    guests: int
    nights: int
    total_ron: int

class ReviewPayload(BaseModel):
    hotel_id: str
    user_id: int
    user_name: str
    rating: int
    comment: str

@app.get("/api/hotels")
def get_hotels():
    return read_hotels()

@app.get("/api/session-data")
def get_session_data():
    conn = get_conn()
    users = [dict(row) for row in conn.execute("SELECT id, name, email, role FROM users ORDER BY id DESC")]
    bookings = [dict(row) for row in conn.execute("SELECT * FROM bookings ORDER BY id DESC")]
    reviews = [dict(row) for row in conn.execute("SELECT * FROM reviews ORDER BY id DESC")]
    conn.close()
    grouped: dict[str, list[dict[str, Any]]] = {}
    for review in reviews:
        grouped.setdefault(review["hotel_id"], []).append(review)
    return {"users": users, "bookings": bookings, "reviews": grouped}

@app.post("/api/register")
def register(payload: RegisterPayload):
    conn = get_conn()
    try:
        cur = conn.execute(
            "INSERT INTO users(name, email, password, role) VALUES (?, ?, ?, ?)",
            (
                payload.name.strip() or "Client",
                payload.email.strip().lower(),
                payload.password,
                payload.role if payload.role in {"admin", "client"} else "client",
            ),
        )
        conn.commit()
        user = conn.execute("SELECT id, name, email, role FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
        return {"user": dict(user)}
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=400, detail="Email already exists.")
    finally:
        conn.close()

@app.post("/api/login")
def login(payload: LoginPayload):
    conn = get_conn()
    user = conn.execute(
        "SELECT id, name, email, role FROM users WHERE email = ? AND password = ?",
        (payload.email.strip().lower(), payload.password),
    ).fetchone()
    conn.close()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials.")
    return {"user": dict(user)}

@app.post("/api/bookings")
def create_booking(payload: BookingPayload):
    conn = get_conn()
    cur = conn.execute(
        "INSERT INTO bookings(user_id, hotel_id, hotel_name, city, check_in, check_out, guests, nights, total_ron) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (payload.user_id, payload.hotel_id, payload.hotel_name, payload.city, payload.check_in, payload.check_out, payload.guests, payload.nights, payload.total_ron),
    )
    conn.commit()
    conn.close()
    return {"id": cur.lastrowid, "ok": True}

@app.delete("/api/bookings/{booking_id}")
def delete_booking(booking_id: int, user_id: int):
    conn = get_conn()
    conn.execute("DELETE FROM bookings WHERE id = ? AND user_id = ?", (booking_id, user_id))
    conn.commit()
    conn.close()
    return {"ok": True}

@app.post("/api/reviews")
def create_review(payload: ReviewPayload):
    conn = get_conn()
    cur = conn.execute(
        "INSERT INTO reviews(hotel_id, user_id, user_name, rating, comment) VALUES (?, ?, ?, ?, ?)",
        (payload.hotel_id, payload.user_id, payload.user_name, payload.rating, payload.comment.strip()),
    )
    conn.commit()
    conn.close()
    return {"id": cur.lastrowid, "ok": True}

@app.delete("/api/reviews/{review_id}")
def delete_review(review_id: int, user_id: int):
    conn = get_conn()
    conn.execute("DELETE FROM reviews WHERE id = ? AND user_id = ?", (review_id, user_id))
    conn.commit()
    conn.close()
    return {"ok": True}

@app.get("/")
def root():
    return FileResponse(BASE_DIR / "static" / "index.html")

@app.get("/favicon.ico")
def favicon():
    return Response(content=b"", media_type="image/x-icon")

app.mount("/", StaticFiles(directory=BASE_DIR / "static", html=True), name="static")
