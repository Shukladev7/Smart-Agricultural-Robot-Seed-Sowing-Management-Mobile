# rpi_control.py
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
import time
import threading
import logging
from typing import Optional

# Try to import gpiozero or RPi.GPIO; otherwise run in mock mode.
USE_GPIOZERO = False
USE_RPI_GPIO = False
try:
    import gpiozero
    USE_GPIOZERO = True
except Exception:
    try:
        import RPi.GPIO as GPIO
        USE_RPI_GPIO = True
    except Exception:
        pass

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("rpi-control")

# Pins (BCM by default) — override by env vars if needed.
LEFT_MOTOR_FORWARD_PIN = int(os.getenv("LEFT_MOTOR_FORWARD_PIN", 17))
LEFT_MOTOR_BACK_PIN = int(os.getenv("LEFT_MOTOR_BACK_PIN", 18))
RIGHT_MOTOR_FORWARD_PIN = int(os.getenv("RIGHT_MOTOR_FORWARD_PIN", 22))
RIGHT_MOTOR_BACK_PIN = int(os.getenv("RIGHT_MOTOR_BACK_PIN", 23))

ACTIONS = {"forward", "back", "left", "right", "stop"}

# --- Controllers ---
class MotorControllerBase:
    def forward(self, speed: float = 1.0): raise NotImplementedError()
    def back(self, speed: float = 1.0): raise NotImplementedError()
    def left(self, speed: float = 1.0): raise NotImplementedError()
    def right(self, speed: float = 1.0): raise NotImplementedError()
    def stop(self): raise NotImplementedError()

class MockMotorController(MotorControllerBase):
    def __init__(self): self.state = "stopped"
    def forward(self, speed=1.0): self.state=f"forward@{speed:.2f}"; logger.info("MOCK: forward speed=%s", speed)
    def back(self, speed=1.0): self.state=f"back@{speed:.2f}"; logger.info("MOCK: back speed=%s", speed)
    def left(self, speed=1.0): self.state=f"left@{speed:.2f}"; logger.info("MOCK: left speed=%s", speed)
    def right(self, speed=1.0): self.state=f"right@{speed:.2f}"; logger.info("MOCK: right speed=%s", speed)
    def stop(self): self.state="stopped"; logger.info("MOCK: stop")

class GPIOZeroMotorController(MotorControllerBase):
    def __init__(self):
        try:
            self.left = gpiozero.Motor(LEFT_MOTOR_FORWARD_PIN, LEFT_MOTOR_BACK_PIN)
            self.right = gpiozero.Motor(RIGHT_MOTOR_FORWARD_PIN, RIGHT_MOTOR_BACK_PIN)
            self.left.stop(); self.right.stop()
            logger.info("GPIOZero motor controller initialized.")
        except Exception as e:
            logger.exception("Failed to init gpiozero: %s", e)
            raise
    def _norm(self, s): return max(0.0, min(1.0, s))
    def forward(self, speed=1.0): s=self._norm(speed); self.left.forward(s); self.right.forward(s); logger.info("forward %s", s)
    def back(self, speed=1.0): s=self._norm(speed); self.left.backward(s); self.right.backward(s); logger.info("back %s", s)
    def left(self, speed=1.0): s=self._norm(speed); self.left.backward(s*0.6); self.right.forward(s); logger.info("left %s", s)
    def right(self, speed=1.0): s=self._norm(speed); self.left.forward(s); self.right.backward(s*0.6); logger.info("right %s", s)
    def stop(self): self.left.stop(); self.right.stop(); logger.info("stop")

class RPiGPIOMotorController(MotorControllerBase):
    def __init__(self):
        import RPi.GPIO as GPIO
        self.GPIO = GPIO
        GPIO.setmode(GPIO.BCM)
        pins=[LEFT_MOTOR_FORWARD_PIN, LEFT_MOTOR_BACK_PIN, RIGHT_MOTOR_FORWARD_PIN, RIGHT_MOTOR_BACK_PIN]
        for p in pins:
            GPIO.setup(p, GPIO.OUT); GPIO.output(p, GPIO.LOW)
        logger.info("RPi.GPIO controller initialized")
    def _reset(self):
        for p in (LEFT_MOTOR_FORWARD_PIN, LEFT_MOTOR_BACK_PIN, RIGHT_MOTOR_FORWARD_PIN, RIGHT_MOTOR_BACK_PIN):
            self.GPIO.output(p, self.GPIO.LOW)
    def forward(self, speed=1.0):
        self._reset(); self.GPIO.output(LEFT_MOTOR_FORWARD_PIN, self.GPIO.HIGH); self.GPIO.output(RIGHT_MOTOR_FORWARD_PIN, self.GPIO.HIGH); logger.info("forward")
    def back(self, speed=1.0):
        self._reset(); self.GPIO.output(LEFT_MOTOR_BACK_PIN, self.GPIO.HIGH); self.GPIO.output(RIGHT_MOTOR_BACK_PIN, self.GPIO.HIGH); logger.info("back")
    def left(self, speed=1.0):
        self._reset(); self.GPIO.output(LEFT_MOTOR_BACK_PIN, self.GPIO.HIGH); self.GPIO.output(RIGHT_MOTOR_FORWARD_PIN, self.GPIO.HIGH); logger.info("left")
    def right(self, speed=1.0):
        self._reset(); self.GPIO.output(LEFT_MOTOR_FORWARD_PIN, self.GPIO.HIGH); self.GPIO.output(RIGHT_MOTOR_BACK_PIN, self.GPIO.HIGH); logger.info("right")
    def stop(self): self._reset(); logger.info("stop")

# Choose controller implementation
try:
    if USE_GPIOZERO:
        _controller = GPIOZeroMotorController()
    elif USE_RPI_GPIO:
        _controller = RPiGPIOMotorController()
    else:
        logger.warning("No GPIO libs found; using MOCK controller.")
        _controller = MockMotorController()
except Exception:
    logger.exception("Error initializing controller; using MOCK.")
    _controller = MockMotorController()

# FastAPI app
app = FastAPI(title="RPi Robot Control (no-auth)")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

_active_timers = []
def schedule_stop_after(seconds: float):
    def _do():
        time.sleep(seconds)
        try:
            _controller.stop()
            logger.info("Auto-stop after %s seconds", seconds)
        except Exception as e:
            logger.exception("Auto-stop failed: %s", e)
    th = threading.Thread(target=_do, daemon=True)
    _active_timers.append(th)
    th.start()

class ControlRequest(BaseModel):
    action: str
    speed: Optional[float] = 100
    duration: Optional[float] = None

@app.get("/health")
def health():
    return {"status":"ok", "mode": "mock" if isinstance(_controller, MockMotorController) else "hw"}

@app.post("/control")
async def control(body: ControlRequest):
    action = (body.action or "").lower()
    if action not in ACTIONS:
        raise HTTPException(status_code=400, detail=f"Unknown action '{action}'")
    try:
        speed_pct = float(body.speed or 100)
    except Exception:
        speed_pct = 100
    speed_pct = max(0.0, min(100.0, speed_pct))
    speed = speed_pct / 100.0

    try:
        if action == "forward": _controller.forward(speed)
        elif action == "back": _controller.back(speed)
        elif action == "left": _controller.left(speed)
        elif action == "right": _controller.right(speed)
        elif action == "stop": _controller.stop()

        if body.duration and body.duration > 0:
            schedule_stop_after(body.duration)

        return {"status":"ok", "action": action, "speed": speed_pct}
    except Exception as e:
        logger.exception("control error: %s", e)
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/{action}")
async def action_get(action: str):
    action_l = action.lower()
    if action_l not in ACTIONS:
        raise HTTPException(status_code=404, detail="Action not supported")
    try:
        if action_l == "forward": _controller.forward(1.0)
        elif action_l == "back": _controller.back(1.0)
        elif action_l == "left": _controller.left(1.0)
        elif action_l == "right": _controller.right(1.0)
        elif action_l == "stop": _controller.stop()
        return {"status":"ok", "action": action_l}
    except Exception as e:
        logger.exception("action_get error: %s", e)
        raise HTTPException(status_code=500, detail=str(e))

@app.on_event("shutdown")
def shutdown_event():
    try:
        if USE_RPI_GPIO:
            import RPi.GPIO as GPIO
            GPIO.cleanup()
            logger.info("GPIO cleaned up")
    except Exception:
        pass
