import subprocess, os
from playwright.sync_api import sync_playwright
FPS=30
ff=subprocess.Popen(["ffmpeg","-y","-loglevel","error","-f","image2pipe","-framerate",str(FPS),"-c:v","mjpeg","-i","-",
  "-c:v","libx264","-preset","veryfast","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart","tmp_reel.mp4"],stdin=subprocess.PIPE)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1080,"height":1920})
    pg.goto("file://"+__import__("os").path.abspath("reel.html")+""); pg.wait_for_timeout(500)
    total=pg.evaluate("TOTAL"); n=int(total*FPS)
    for i in range(n):
        pg.evaluate(f"render({i/FPS})")
        ff.stdin.write(pg.screenshot(type="jpeg",quality=92))
    b.close()
ff.stdin.close(); rc=ff.wait()
if rc==0: os.replace("tmp_reel.mp4","2026-12-29-season-wrap.mp4")
print("rc",rc,n)
