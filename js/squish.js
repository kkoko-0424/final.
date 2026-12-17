/* 勾麵捏 捏捏引擎
   用法：const s = new Squishy(容器元素, { src:'img/jelly.webp', mode:'soft', soft:.6, bounce:.55 })
   mode：soft（Q軟回彈）、crisp（脆皮，捏幾下會碎）、clay（黏土，捏了不回彈）
   做法：把商品去背圖貼在 WebGL 網格上，按壓的地方網格往內縮，放開後用彈簧物理回彈。 */
(function () {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const VS = `attribute vec2 a;varying vec2 uv;varying float sh;
uniform vec2 P,D,box,scr;uniform float d,r,sq,t,wob,pinch,dpull;uniform int nd;uniform vec4 dA[40];uniform vec2 dD[40];
void main(){
 vec2 p0=(a-.5)*box,p=p0,pd=vec2(0.);float ps=0.;
 for(int i=0;i<40;i++){if(i>=nd)break;vec2 qq=p0-dA[i].xy;float ff=exp(-dot(qq,qq)/(dA[i].w*dA[i].w));pd+=qq*ff*dA[i].z;p+=dD[i]*ff;ps+=ff*dA[i].z;}
 p-=pd*min(1.,.5/max(ps,.001))*dpull;
 vec2 q=p0-P;float f=exp(-dot(q,q)/(r*r));
 p-=q*f*d*pinch;
 p+=D*f;
 float by=(p.y/box.y+.5);
 p.y=p.y*(1.-sq*.17)+box.y*.5*sq*.17;
 p.x*=1.+sq*.12*(.4+by*.9);
 float L=length(p)+.001;
 p+=p/L*sin(L*.045-t*16.)*wob*4.;
 sh=min(.45,f*max(d,0.)*.42+min(ps,.6)*.45);
 uv=a;
 gl_Position=vec4(p*2./scr*vec2(1.,-1.),0.,1.);
}`;
  const FS = `precision mediump float;varying vec2 uv;varying float sh;uniform sampler2D T;
uniform float crisp,crack,burst,asp,shine;uniform vec2 hitUV;uniform vec3 crustMul,innerCol;
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
void main(){vec4 c=texture2D(T,uv);
 if(crisp>.5&&c.a>.01){
  vec3 base=c.rgb/c.a;
  vec2 g=vec2(uv.x*asp,uv.y)*7.;vec2 ip=floor(g),fp=fract(g);
  float d1=8.,d2=8.;vec2 cid;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=vec2(i,j);vec2 pt=o+h2(ip+o)*.85+.075;float d=length(pt-fp);
   if(d<d1){d2=d1;d1=d;cid=ip+o;}else if(d<d2)d2=d;}
  float edge=d2-d1;float hv=h2(cid+7.).x;
  vec2 cc=(cid+.5)/7.;cc.x/=asp;float near=length((cc-hitUV)*vec2(asp,1.));
  float show=step(hv,crack*1.6-near*.9);
  vec3 crust=base*crustMul;
  crust+=pow(max(0.,1.-length(fp-vec2(.35,.3))*2.2),3.)*.16*(1.-burst);
  vec3 inner=mix(base,innerCol,.5);
  float line=1.-smoothstep(.03,.03+.05*crack,edge);
  vec3 col=mix(crust,inner*.92,line*show);
  float keep=step(.8,hv)*smoothstep(.04,.1,edge);
  col=mix(col,mix(inner,crust,keep),burst);
  c.rgb=col*c.a;}
 c.rgb*=1.-sh;
 c.rgb+=c.a*shine*.25*smoothstep(.55,1.,1.-length(uv-vec2(.35,.28))*1.6);
 gl_FragColor=c;}`;

  /* 所有捏捏共用一個動畫迴圈，沒在動的就不重畫 */
  const all = new Set();
  let last = performance.now(), running = false;
  function loop(now) {
    const dt = Math.min(.033, (now - last) / 1000); last = now;
    let any = false;
    for (const s of all) if (s.step(dt)) any = true;
    if (any) requestAnimationFrame(loop); else running = false;
  }
  function kick() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); } }


  class Squishy {
    constructor(el, o = {}) {
      this.el = el;
      this.o = Object.assign({
        mode: 'soft', soft: .6, bounce: .55, fit: .82, maxHits: 6, shine: 0,
        crustMul: [.86, .6, .34], innerCol: [1, .95, .82],
        crumbs: ['#f2b35a', '#e08b33', '#fbe3b0', '#c8732a'],
        shards: ['#b9611c', '#a5541a', '#cf7a2c', '#8e4512'],
        bubbles: true, onSquish: null, onChange: null
      }, o);
      this.C = { hits: 0, crack: 0, crackT: 0, burst: false, uv: [.5, .5] };
      this.K = { dents: [], flat: 0 };
      this.S = { held: false, d: 0, dv: 0, sq: 0, sv: 0, D: [0, 0], Dv: [0, 0], P: [0, 0], start: [0, 0], cur: [0, 0], wob: 0, holdT: 0, id: null };
      this.T = 0; this.parts = []; this.dirty = true; this.U = {};
      el.classList.add('squishy');
      this.shadow = document.createElement('div'); this.shadow.className = 'sq-shadow';
      this.cv = document.createElement('canvas'); this.cv.className = 'sq-gl';
      this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', o.label || '可以按壓的捏捏');
      this.fx = document.createElement('canvas'); this.fx.className = 'sq-fx';
      el.append(this.shadow, this.cv, this.fx);
      this.fctx = this.fx.getContext('2d');
      if (this.o.src) this.load(this.o.src);
      this.bind();
      new ResizeObserver(() => { this.size(); this.dirty = true; kick(); }).observe(el);
      all.add(this);
    }

    load(src) {
      this.o.src = src;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.img = img;
        if (!this.gl) { try { this.ok = this.initGL(); } catch (e) { this.ok = false; } }
        if (this.ok) this.upload(); else this.fallback();
        try { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d'); x.drawImage(img, 0, 0); this.hit = x.getImageData(0, 0, c.width, c.height); } catch (e) { this.hit = null; }
        this.size(); this.dirty = true; kick();
        this.el.classList.add('ready');
      };
      img.src = src;
    }

    initGL() {
      const gl = this.cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
      if (!gl) return false;
      this.gl = gl;
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(x); return x; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
      const N = 56, v = [], ix = [];
      for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) v.push(x / N, y / N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * (N + 1) + x; ix.push(i, i + 1, i + N + 1, i + 1, i + N + 2, i + N + 1); }
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
      const al = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
      this.U.n = ix.length;
      for (const k of ['P', 'D', 'box', 'scr', 'd', 'r', 'sq', 't', 'wob', 'pinch', 'crisp', 'crack', 'burst', 'asp', 'hitUV', 'nd', 'dA', 'dD', 'crustMul', 'innerCol', 'shine', 'dpull']) this.U[k] = gl.getUniformLocation(pr, k);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
      for (const [p, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, val);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      return true;
    }
    upload() { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.img); }
    fallback() { this.c2 = this.c2 || this.cv.getContext('2d'); }

    size() {
      const r = this.el.getBoundingClientRect(); this.W = r.width; this.H = r.height;
      if (!this.W || !this.H) return;
      const dpr = this.dpr = Math.min(devicePixelRatio || 1, 2);
      for (const c of [this.cv, this.fx]) { c.width = Math.round(this.W * dpr); c.height = Math.round(this.H * dpr); }
      this.fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const ia = this.img ? this.img.naturalWidth / this.img.naturalHeight : 1;
      const f = this.o.fit;
      this.bw = Math.min(this.W * f, this.H * f * ia); this.bh = this.bw / ia;
      Object.assign(this.shadow.style, { width: this.bw * .78 + 'px', height: this.bh * .16 + 'px', top: (this.H / 2 + this.bh / 2 - this.bh * .1) + 'px' });
      if (this.ok) this.gl.viewport(0, 0, this.cv.width, this.cv.height);
    }

    onItem(px, py) {
      const u = px / this.bw + .5, v = py / this.bh + .5; if (u < 0 || u > 1 || v < 0 || v > 1) return false;
      if (!this.hit) return true;
      const h = this.hit, X = Math.floor(u * (h.width - 1)), Y = Math.floor(v * (h.height - 1));
      return h.data[(Y * h.width + X) * 4 + 3] > 60;
    }
    local(e) { const r = this.el.getBoundingClientRect(); return [e.clientX - r.left - this.W / 2, e.clientY - r.top - this.H / 2]; }

    bind() {
      const cv = this.cv, S = this.S;
      cv.addEventListener('pointerdown', e => {
        const p = this.local(e); if (!this.onItem(...p)) return;
        e.preventDefault(); S.id = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (_) { }
        this.el.classList.add('on'); this.press(p);
      });
      cv.addEventListener('pointermove', e => {
        if (S.held && e.pointerId === S.id) S.cur = this.local(e);
        else if (e.pointerType === 'mouse') cv.style.cursor = this.onItem(...this.local(e)) ? 'grab' : '';
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, e => { if (e.pointerId === S.id) { this.el.classList.remove('on'); this.release(); S.id = null; } });
      cv.addEventListener('contextmenu', e => e.preventDefault());
    }

    press(p) {
      const S = this.S; S.held = true; S.P = [...p]; S.start = [...p]; S.cur = [...p]; S.holdT = 0;
      this.bubble(p);
      kick();
    }
    release() {
      const S = this.S, C = this.C; if (!S.held) return; S.held = false;
      if (this.o.mode === 'clay') { this.clayRelease(); return; }
      const strength = Math.min(1, .4 + S.d);
      S.wob = reduce ? 0 : .6 + strength * .6;
      this.crumbs(S.P, Math.round(3 + strength * 5));
      if (this.o.mode === 'crisp' && !C.burst) {
        C.hits++; C.uv = [S.P[0] / this.bw + .5, S.P[1] / this.bh + .5]; C.crackT = C.hits / this.o.maxHits;
        if (C.hits >= this.o.maxHits) { C.burst = true; C.crackT = 1; this.shatter(); this.bubble([0, 0], true); }
        else this.bubble(S.P);
      } else this.sparkle(S.P, Math.round(4 + strength * 8), S.holdT > .6);
      this.done();
    }
    clayRelease() {
      const S = this.S, K = this.K, soft = this.o.soft, r = this.bw * (.2 + soft * .14), amt = Math.max(0, S.d) * (.55 + soft * .4);
      const dent = { x: S.P[0], y: S.P[1], a: amt, r, dx: S.D[0], dy: S.D[1], age: 0 };
      if (K.dents.length < 40) K.dents.push(dent);
      else { let best = K.dents[0], bd = 1e9; for (const o of K.dents) { const dd = (o.x - dent.x) ** 2 + (o.y - dent.y) ** 2; if (dd < bd) { bd = dd; best = o; } } best.a = Math.min(.9, best.a + amt * .5); best.dx += dent.dx * .5; best.dy += dent.dy * .5; best.age = 0; }
      K.flat = Math.min(1.6, K.flat + Math.max(0, S.sq) * .3); K.flatAge = 0;
      S.d = S.dv = S.sq = S.sv = 0; S.D = [0, 0]; S.Dv = [0, 0];
      this.sparkle(S.P, 4, false);
      this.done();
    }
    done() {
      try { const n = (+localStorage.getItem('gomenne-squish') || 0) + 1; localStorage.setItem('gomenne-squish', n); } catch (e) { }
      this.o.onSquish && this.o.onSquish(this);
      this.o.onChange && this.o.onChange(this);
      kick();
    }

    /* 對外的控制 */
    setMode(m) { this.o.mode = m; this.o.onChange && this.o.onChange(this); this.dirty = true; kick(); }
    reset() {
      Object.assign(this.C, { hits: 0, crack: 0, crackT: 0, burst: false });
      this.K.dents = []; this.K.flat = 0; this.S.wob = reduce ? 0 : 1;
      this.bubble([0, 0], true);
      this.o.onChange && this.o.onChange(this); this.dirty = true; kick();
    }
    poke() { const p = [(Math.random() - .5) * this.bw * .3, (Math.random() - .5) * this.bh * .3]; this.press(p); setTimeout(() => this.release(), 420); }
    set(o) { Object.assign(this.o, o); if (o.src) this.load(o.src); this.dirty = true; kick(); }

    shatter() {
      this.el.classList.remove('shake'); void this.el.offsetWidth; if (!reduce) this.el.classList.add('shake');
      if (reduce) return;
      const n = Math.round(30 + this.bw / 8);
      for (let i = 0; i < n; i++) {
        let x, y, t = 0; do { x = (Math.random() - .5) * this.bw; y = (Math.random() - .5) * this.bh; t++; } while (!this.onItem(x, y) && t < 20);
        const a = Math.atan2(y, x) + (Math.random() - .5) * .8, s = 3 + Math.random() * 7, k = 3 + (Math.random() * 3 | 0), r = 4 + Math.random() * this.bw / 30, pts = [];
        for (let j = 0; j < k; j++) { const g = j / k * Math.PI * 2 + Math.random() * .6; pts.push([Math.cos(g) * r * (.6 + Math.random() * .5), Math.sin(g) * r * (.6 + Math.random() * .5)]); }
        this.parts.push({ x: x + this.W / 2, y: y + this.H / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 4, r, life: 1.6, rot: Math.random() * 6, vr: (Math.random() - .5) * .4, pts, c: this.o.shards[Math.random() * this.o.shards.length | 0] });
      }
    }
    crumbs(p, n) {
      if (reduce) return;
      const cols = this.o.mode === 'crisp' && !this.C.burst ? this.o.shards : this.o.crumbs;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 4;
        this.parts.push({ x: p[0] + this.W / 2, y: p[1] + this.H / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2.5, r: 2 + Math.random() * 3.5, life: 1, c: cols[Math.random() * cols.length | 0] });
      }
    }
    /* 不出現文字，改成星星和閃光：點下去冒一點，力道越大越多 */
    bubble(p, big) {
      if (reduce || !this.o.bubbles) return;
      this.sparkle(p, big === true ? 26 : 7, big === true);
    }
    sparkle(p, n, wide) {
      if (reduce) return;
      const cols = ['#ffd866', '#ffffff', '#f7a8c0', '#a9e6ee', '#fff3a8'];
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = (wide ? 3.5 : 2.2) + Math.random() * (wide ? 6 : 4);
        this.parts.push({
          star: Math.random() < .45 ? 5 : 4, x: p[0] + this.W / 2 + (Math.random() - .5) * 20, y: p[1] + this.H / 2 + (Math.random() - .5) * 20,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.8, r: (wide ? 9 : 7) + Math.random() * (wide ? 13 : 9), life: 1 + Math.random() * .5,
          rot: Math.random() * 6, vr: (Math.random() - .5) * .2, tw: Math.random() * 6, c: cols[Math.random() * cols.length | 0]
        });
      }
    }

    /* 每一格：彈簧物理，回傳 true 代表還在動 */
    step(dt) {
      if (!this.img || !this.W) return false;
      const S = this.S, C = this.C, K = this.K, soft = this.o.soft, bounce = this.o.bounce;
      const k = 90 - soft * 40 + bounce * 120, c = 2 * Math.sqrt(k) * (1.05 - bounce * .85);
      this.T += dt;
      if (S.held) S.holdT += dt;
      const target = S.held ? Math.min(1, .55 + S.holdT * 1.2) : 0;
      S.dv += ((target - S.d) * k - S.dv * c) * dt; S.d += S.dv * dt;
      const sqT = S.held ? (.35 + soft * .65) * S.d : 0;
      S.sv += ((sqT - S.sq) * k * .8 - S.sv * c * .9) * dt; S.sq += S.sv * dt;
      const clayM = this.o.mode === 'clay', lim = this.bw * (clayM ? .3 : .18);
      for (let i = 0; i < 2; i++) {
        let tg = S.held ? (S.cur[i] - S.start[i]) * (clayM ? .8 : .6) : 0; tg = Math.max(-lim, Math.min(lim, tg));
        S.Dv[i] += ((tg - S.D[i]) * k * .6 - S.Dv[i] * c * .8) * dt; S.D[i] += S.Dv[i] * dt;
      }
      C.crack += (C.crackT - C.crack) * Math.min(1, dt * 10);
      S.wob *= Math.exp(-dt * (6 - bounce * 3.5));
      /* 黏土：留下的凹陷和擠壓，放手後停一下再慢慢恢復（約 3～4 秒） */
      let healing = false;
      if (clayM) {
        const k2 = Math.exp(-dt / 1.3);
        for (let i = K.dents.length - 1; i >= 0; i--) {
          const o = K.dents[i]; o.age = S.held ? 0 : o.age + dt; if (o.age < .5) { healing = true; continue; }
          o.a *= k2; o.dx *= k2; o.dy *= k2; healing = true;
          if (o.a < .004 && Math.abs(o.dx) + Math.abs(o.dy) < .3) K.dents.splice(i, 1);
        }
        K.flatAge = S.held ? 0 : (K.flatAge || 0) + dt;
        if (K.flat > .002 && K.flatAge > .5) { K.flat *= k2; healing = true; } else if (K.flat <= .002) K.flat = 0;
        if (healing && this.o.onChange && Math.random() < dt * 4) this.o.onChange(this);
      }
      const moving = S.held || Math.abs(S.d) + Math.abs(S.dv) + Math.abs(S.sq) + Math.abs(S.sv) + Math.abs(S.D[0]) + Math.abs(S.D[1]) + Math.abs(S.Dv[0]) + Math.abs(S.Dv[1]) > .002 || S.wob > .003 || Math.abs(C.crackT - C.crack) > .002 || this.parts.length > 0 || healing;
      if (!moving && !this.dirty) return false;
      this.dirty = false;
      const jit = S.held && !reduce ? Math.sin(this.T * 40) * .4 * Math.min(1, S.holdT) : 0;
      const W = this.W, H = this.H, bw = this.bw, bh = this.bh, clay = this.o.mode === 'clay', crisp = this.o.mode === 'crisp';

      if (this.ok) {
        const gl = this.gl, U = this.U;
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(U.P, S.P[0] + jit, S.P[1]); gl.uniform2f(U.D, S.D[0], S.D[1]);
        gl.uniform2f(U.box, bw, bh); gl.uniform2f(U.scr, W, H);
        gl.uniform1f(U.d, S.d); gl.uniform1f(U.r, bw * (.16 + soft * .14)); gl.uniform1f(U.sq, S.sq + (clay ? K.flat : 0));
        const n = clay ? K.dents.length : 0; gl.uniform1i(U.nd, n);
        if (n) { const A = new Float32Array(160), B = new Float32Array(80); K.dents.forEach((o, i) => { A.set([o.x, o.y, o.a, o.r], i * 4); B.set([o.dx, o.dy], i * 2); }); gl.uniform4fv(U.dA, A); gl.uniform2fv(U.dD, B); }
        gl.uniform1f(U.t, this.T); gl.uniform1f(U.wob, S.wob); gl.uniform1f(U.pinch, clay ? -(.12 + soft * .12) : (.3 + soft * .35) * (crisp && !C.burst ? .55 : 1)); gl.uniform1f(U.dpull, clay ? -.6 : 1);
        gl.uniform1f(U.crisp, crisp ? 1 : 0); gl.uniform1f(U.crack, C.crack); gl.uniform1f(U.burst, C.burst ? 1 : 0);
        gl.uniform1f(U.asp, bw / bh); gl.uniform2f(U.hitUV, C.uv[0], C.uv[1]);
        gl.uniform3fv(U.crustMul, this.o.crustMul); gl.uniform3fv(U.innerCol, this.o.innerCol); gl.uniform1f(U.shine, this.o.shine);
        gl.drawElements(gl.TRIANGLES, U.n, gl.UNSIGNED_SHORT, 0);
      } else if (this.c2) {
        const x = this.c2, sq = S.sq + (clay ? K.flat : 0);
        x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.clearRect(0, 0, W, H);
        const sx = 1 + sq * .12, sy = 1 - sq * .17;
        x.drawImage(this.img, W / 2 - bw * sx / 2, H / 2 + bh / 2 - bh * sy, bw * sx, bh * sy);
      }
      const fsq = S.sq + (clay ? K.flat : 0);
      this.shadow.style.transform = `translateX(-50%) scale(${1 + fsq * .15},${1 - fsq * .1})`;

      const f = this.fctx; f.clearRect(0, 0, W, H);
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const q = this.parts[i];
        q.vy += .25; q.x += q.vx; q.y += q.vy; q.life -= dt * 1.4;
        if (q.life <= 0) { this.parts.splice(i, 1); continue; }
        f.globalAlpha = Math.min(1, q.life); f.fillStyle = q.c; f.beginPath();
        if (q.star) {
          q.vx *= .96; q.vy = q.vy * .96 - .18; q.rot += q.vr; q.tw += dt * 14;
          const sc = (.75 + .25 * Math.sin(q.tw)) * Math.min(1, q.life * 1.6), R = q.r * sc;
          f.save(); f.translate(q.x, q.y); f.rotate(q.rot); f.beginPath();
          const k = q.star, inner = k === 4 ? .28 : .45;
          for (let j = 0; j < k * 2; j++) { const g = j / (k * 2) * Math.PI * 2 - Math.PI / 2, rr = j % 2 ? R * inner : R; j ? f.lineTo(Math.cos(g) * rr, Math.sin(g) * rr) : f.moveTo(Math.cos(g) * rr, Math.sin(g) * rr); }
          f.closePath(); f.shadowColor = q.c === '#ffffff' ? '#a9e6ee' : q.c; f.shadowBlur = 8; f.fill();
          if (k === 5) { f.shadowBlur = 0; f.lineWidth = 1.5; f.strokeStyle = 'rgba(47,47,54,.55)'; f.stroke(); }
          f.restore();
        } else if (q.pts) {
          q.rot += q.vr; f.save(); f.translate(q.x, q.y); f.rotate(q.rot); q.pts.forEach((p, k) => k ? f.lineTo(...p) : f.moveTo(...p)); f.closePath(); f.fill();
          f.fillStyle = 'rgba(255,255,255,.45)'; f.beginPath(); f.arc(q.pts[0][0] * .3, q.pts[0][1] * .3, q.r * .25, 0, 7); f.fill(); f.restore();
        } else { f.arc(q.x, q.y, q.r, 0, 7); f.fill(); }
      }
      f.globalAlpha = 1;
      return true;
    }
  }
  window.Squishy = Squishy;
})();
