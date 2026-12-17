// iOS 锁屏暂停补丁：iOS 不支持网页锁屏（Wake Lock API 只在安卓/桌面），锁屏时间一到就息屏，
// 页面被系统挂起、播放中断。这里的等效做法是让一个静音 video 一直「播放」—— iOS 对正在播放的
// 视频不熄屏。视频源是一张 64×64 黑画布的 captureStream，不需要任何视频文件。
// 只在 iOS 浏览器 + 播放中启动；暂停、结束或切走即销毁。桌面 Electron 不走这条路
// （桌面锁屏是系统行为，由 useElectronDisplaySleepBlocker 管）。

let keepAwakeVideo: HTMLVideoElement | null = null;
let keepAwakeCanvas: HTMLCanvasElement | null = null;
let keepAwakeRaf = 0;

function isIosBrowser(): boolean {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent;
    // iPadOS 13+ 的 UA 是 Macintosh，靠最大触摸点数区分真机
    const isIosDevice = /iPad|iPhone|iPod/.test(ua)
        || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 0);
    // 桌面 Electron 里 window.electron 存在，不在这里常驻视频
    return isIosDevice && typeof window !== 'undefined'
        && !(window as unknown as { electron?: unknown }).electron;
}

export function startIosKeepAwake(): void {
    if (keepAwakeVideo || !isIosBrowser()) return;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, 64, 64);
    const stream = canvas.captureStream(1);
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0;pointer-events:none;left:-10px;top:-10px;';
    video.play().catch(() => {});
    // 画布本身一直在出帧；留着绘制循环，个别 iOS 版本在静止画布上可能停流
    const draw = () => {
        keepAwakeRaf = requestAnimationFrame(draw);
    };
    draw();
    keepAwakeCanvas = canvas;
    keepAwakeVideo = video;
}

export function stopIosKeepAwake(): void {
    if (keepAwakeRaf) cancelAnimationFrame(keepAwakeRaf);
    keepAwakeRaf = 0;
    if (keepAwakeVideo) {
        keepAwakeVideo.pause();
        keepAwakeVideo.srcObject = null;
        keepAwakeVideo.remove();
        keepAwakeVideo = null;
    }
    if (keepAwakeCanvas) {
        keepAwakeCanvas = null;
    }
}
