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
vec3 pal(float t2,vec3 a,vec3 b,vec3 c2,vec3 d){return a+b*cos(6.28318*(c2*t2+d));}
void main(){
  vec2 uv=(gl_FragCoord.xy/res-.5)*2.;
  uv.x*=res.x/res.y;
  float zoom=exp(-t*.05)*1.5+.5;
  vec2 center=vec2(-.745,.186);
  vec2 c2=uv*zoom+center;
  vec2 z=vec2(0);
  float iter=0.;
  float maxIter=200.;
  for(float i=0.;i<200.;i++){
    if(dot(z,z)>4.)break;
    z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)+c2;
    iter=i;
  }
  if(iter>=maxIter-1.){
    float interior=1./(1.+dot(z,z));
    fragColor=vec4(vec3(interior*.05),1);
    return;
  }
  float smooth2=iter-log(log(length(z)))/log(2.);
  float f=smooth2/maxIter;
  vec3 col=pal(f+t*.02,
    vec3(.5,.5,.5),vec3(.5,.5,.5),
    vec3(1.,1.,.5),vec3(.0,.1,.2));
  col+=pal(f*3.+t*.05,
    vec3(.5,.5,.5),vec3(.5,.5,.5),
    vec3(.8,.5,.4),vec3(.0,.3,.6))*.3;
  col*=1.-exp(-smooth2*.05);
  fragColor=vec4(col,1);
}