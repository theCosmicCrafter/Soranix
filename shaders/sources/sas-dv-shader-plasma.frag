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
vec3 hsv2rgb(vec3 c){
  vec4 K=vec4(1.,2./3.,1./3.,3.);
  vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www);
  return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y);
}
void main(){
  vec2 uv=(gl_FragCoord.xy/res-.5)*2.;
  uv.x*=res.x/res.y;
  float v=0.;
  v+=sin(uv.x*3.+t);
  v+=sin(uv.y*3.+t*1.1);
  v+=sin((uv.x+uv.y)*3.+t*.9);
  float r2=sqrt(uv.x*uv.x+uv.y*uv.y);
  v+=sin(r2*5.-t*1.3);
  v+=sin(atan(uv.y,uv.x)*4.+t*.7);
  v=(v+5.)/10.;
  vec3 col=hsv2rgb(vec3(v+t*.05,.85,.95));
  col+=hsv2rgb(vec3(v*.5+.5+t*.03,.7,1.))*0.3;
  fragColor=vec4(col,1);
}