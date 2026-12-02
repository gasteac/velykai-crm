// Uso: iniciarCredito() una vez cargado el DOM. Devuelve una función de limpieza.
export function iniciarCredito() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const strip = document.querySelector('.site-credit');
  const canvas = strip?.querySelector('canvas');
  const context = canvas?.getContext('2d');
  if (!context) return () => {};
  const sparks = Array.from({ length: 22 }, () => ({ life: Math.random() }));
  let visible = false;
  let heat = 0.35;
  let timer;

  const spawn = (spark, width, height) => Object.assign(spark, {
    x: width / 2 + (Math.random() - 0.5) * Math.min(width, 260),
    y: height + Math.random() * 10,
    vx: (Math.random() - 0.5) * 16,
    vy: -14 - Math.random() * 34,
    size: 0.4 + Math.random() * 0.9,
    life: 1,
    fade: 0.4 + Math.random() * 0.6,
  });

  let frame = 0;
  let last = performance.now();
  const tick = now => {
    frame = requestAnimationFrame(tick);
    const delta = now - last;
    last = now;
    if (!visible || document.hidden) return;
    const time = now / 1000;
    const ratio = Math.min(devicePixelRatio, 2);
    const { clientWidth: width, clientHeight: height } = canvas;
    if (canvas.width !== Math.round(width * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = 'lighter';
    const step = Math.min(delta, 50) / 1000;
    for (const spark of sparks) {
      spark.life -= spark.fade * step || step;
      if (spark.life <= 0 || spark.x === undefined) {
        if (Math.random() < heat) spawn(spark, width, height);
        continue;
      }
      spark.x += (spark.vx + Math.sin(time * 2.4 + spark.y * 0.05) * 18) * step;
      spark.y += spark.vy * step;
      context.fillStyle = `rgba(255, ${Math.round(70 + spark.life * 110)}, ${Math.round(20 + spark.life * 40)}, ${spark.life})`;
      context.beginPath();
      context.arc(spark.x, spark.y, spark.size, 0, 6.2832);
      context.fill();
    }
  };
  const roll = () => strip.classList.toggle('is-lit');
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    clearInterval(timer);
    if (visible) {
      setTimeout(roll, 250);
      timer = setInterval(roll, 3600);
    } else strip.classList.remove('is-lit');
  }, { threshold: 0.4 });
  observer.observe(strip);
  strip.addEventListener('pointerenter', () => { heat = 1; });
  strip.addEventListener('pointerleave', () => { heat = 0.35; });
  frame = requestAnimationFrame(tick);
  return () => {
    clearInterval(timer);
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
}
