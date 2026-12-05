#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform float u_time;
uniform float u_delta;
uniform vec2 u_resolution;
uniform float u_speed;
uniform float u_glow;
uniform float u_bass;
uniform float u_mid;
uniform float u_treble;
uniform float u_energy;
uniform float u_beat;
uniform float u_mood;
uniform sampler2D u_spectrum;
uniform sampler2D u_aiTex;
uniform sampler2D u_aiTexPrev;
uniform float u_aiTexMorph;
uniform float u_aiMix;
uniform sampler2D u_prevFrame;

uniform float t;
uniform vec2 res;
float hash(float n){return fract(sin(n)*43758.5453);}
float noise(float x){float i=floor(x);float f=fract(x);f=f*f*(3.-2.*f);return mix(hash(i),hash(i+1.),f);}
void main(){
  vec2 uv=gl_FragCoord.xy/res;
  float time=t;
  float glitch=step(.98,noise(time*10.))*noise(time*17.);
  float glitch2=step(.97,noise(time*7.+40.));
  vec2 shift=vec2(noise(uv.y*5.+time*3.)-.5,0.)*glitch*.04;
  vec2 shift2=vec2((hash(floor(uv.y*20.)+time)-.5)*glitch2*.08,0.);
  float blockGlitch=step(.96,noise(floor(uv.y*15.)/15.+time*5.));
  vec2 blockShift=vec2((hash(floor(uv.y*15.)+time*3.)-.5)*blockGlitch*.15,0.);
  float totalShift=length(shift)+length(shift2)+length(blockShift);
  float rr=sin(uv.x*80.+time*4.)*.5+.5;
  float gg=sin(uv.y*60.-time*3.)*.5+.5;
  float bb=sin((uv.x+uv.y)*40.+time*2.)*.5+.5;
  float plasma=sin(uv.x*5.+time)*sin(uv.y*4.-time*.7);
  vec3 base=vec3(rr*.3+plasma*.2,gg*.4+plasma*.1,bb*.5+plasma*.3);
  base+=vec3(.1,.05,.2)*sin(time+uv.x*3.)*.5;
  vec2 uvR=uv+shift+shift2+blockShift+vec2(.003,0.)*totalShift*5.;
  vec2 uvG=uv+shift*.5+shift2*.5+blockShift*.5;
  vec2 uvB=uv+shift+shift2+blockShift-vec2(.003,0.)*totalShift*5.;
  uvR=clamp(uvR,0.,1.);uvG=clamp(uvG,0.,1.);uvB=clamp(uvB,0.,1.);
  vec3 col=vec3(
    sin(uvR.x*5.+time)*sin(uvR.y*4.-time*.7)*.5+.5,
    sin(uvG.x*5.+time)*sin(uvG.y*4.-time*.7)*.5+.5,
    sin(uvB.x*5.+time)*sin(uvB.y*4.-time*.7)*.5+.5
  );
  col=mix(col,base,.5);
  float scan=sin(uv.y*res.y*.5)*0.03;
  col+=scan;
  float vign=(1.-length((uv-.5)*1.5));
  col*=vign;
  float noise2=hash(uv.x*uv.y*time)*.04;
  col+=noise2;
  col+=vec3(.08,.0,.12)*glitch;
  fragColor=vec4(clamp(col,0.,1.),1);
}