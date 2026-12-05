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
vec2 hash2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
void main(){
  vec2 uv=gl_FragCoord.xy/res;
  uv.x*=res.x/res.y;
  uv*=5.;
  vec2 i=floor(uv),f=fract(uv);
  float m1=8.,m2=8.;vec2 mg,mr;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    vec2 g=vec2(float(x),float(y));
    vec2 o=hash2(i+g);
    o=.5+.45*sin(t*.6+6.2831*o);
    vec2 r2=g+o-f;
    float d=dot(r2,r2);
    if(d<m1){m2=m1;m1=d;mr=r2;mg=g;}
    else if(d<m2){m2=d;}
  }
  float edge=m2-m1;
  float border=1.-smoothstep(.0,.08,sqrt(edge));
  vec3 id=vec3(hash2(i+mg),fract(hash2(i+mg).x*13.7));
  vec3 col=vec3(.02,.05,.1);
  col+=id*.3*smoothstep(.5,1.,1.-sqrt(m1));
  vec3 glow=vec3(.1,.5,1.)*(1.-id.z*.5);
  glow=mix(glow,vec3(1.,.3,.8),id.z);
  col+=glow*border*1.5;
  col+=glow*.2*pow(1.-sqrt(m1),3.);
  col+=vec3(.02,.1,.2)*sin(t+id.x*6.28)*.5+.5;
  fragColor=vec4(col,1);
}