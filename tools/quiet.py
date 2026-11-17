"""The worker stays out of the way on Windows:
  * no black windows: every program it starts (ffmpeg, ffprobe, python, node) runs without a console window (the
    worker itself runs hidden, and each console program would otherwise flash its own window);
  * lower priority: the worker and everything it starts run "below normal", so the browser and the person's own work
    always come first and the laptop stays smooth while a video is built (a build just takes a little longer).
Imported first by common.py and worker.py, so every tool gets it."""
import subprocess
import sys

if sys.platform == "win32" and not getattr(subprocess, "_mf_quiet", False):
    import ctypes

    BELOW_NORMAL = 0x00004000  # BELOW_NORMAL_PRIORITY_CLASS
    try:
        k32 = ctypes.windll.kernel32
        k32.GetCurrentProcess.restype = ctypes.c_void_p
        k32.SetPriorityClass.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
        k32.SetPriorityClass(k32.GetCurrentProcess(), BELOW_NORMAL)
    except Exception:
        pass
    _start = subprocess.Popen.__init__

    def _quiet(self, *args, **kwargs):
        kwargs["creationflags"] = (kwargs.get("creationflags") or 0) | subprocess.CREATE_NO_WINDOW | BELOW_NORMAL
        _start(self, *args, **kwargs)

    subprocess.Popen.__init__ = _quiet
    subprocess._mf_quiet = True
