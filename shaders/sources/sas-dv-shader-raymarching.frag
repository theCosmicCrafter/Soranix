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
#define MAX_STEPS 80
#define MAX_DIST 20.
#define SURF_DIST .001

float sdSphere(vec3 p,float r){return length(p)-r;}
float sdBox(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}

float map(vec3 p){
  float time=t*.5;
  vec3 q=p;
  q.xz=mat2(cos(time),sin(time),-sin(time),cos(time))*q.xz;
  
  float sphere=sdSphere(q,1.);
  vec3 bp=q+vec3(sin(time*.7)*1.8,cos(time*.5)*.4,0.);
  float blob1=sdSphere(bp,.6);
  vec3 bp2=q+vec3(-sin(time*.6)*1.5,-cos(time*.8)*.3,sin(time*.4));
  float blob2=sdSphere(bp2,.5);
  
  float d=smin(sphere,blob1,.6);
  d=smin(d,blob2,.5);
  float floor2=p.y+1.8;
  return smin(d,floor2,.3);
}

vec3 normal(vec3 p){
  float e=.001;
  return normalize(vec3(map(p+vec3(e,0,0))-map(p-vec3(e,0,0)),
                        map(p+vec3(0,e,0))-map(p-vec3(0,e,0)),
                        map(p+vec3(0,0,e))-map(p-vec3(0,0,e))));
}

float ao(vec3 p,vec3 n){
  float occ=0.,s=1.;
  for(int i=1;i<=5;i++){float h=float(i)*.1;occ+=s*(h-map(p+n*h));s*=.75;}
  return clamp(1.-2.*occ,0.,1.);
}

float raymarch(vec3 ro,vec3 rd){
  float d=0.;
  for(int i=0;i<MAX_STEPS;i++){vec3 p=ro+rd*d;float h=map(p);if(h<SURF_DIST||d>MAX_DIST)break;d+=h;}
  return d;
}

void main(){
  vec2 uv=(gl_FragCoord.xy/res-.5)*vec2(res.x/res.y,1.)*2.;
  vec3 ro=vec3(0.,0.,4.);
  vec3 rd=normalize(vec3(uv,-1.5));
  
  float d=raymarch(ro,rd);
  vec3 col=vec3(.04,.02,.06);
  
  if(d<MAX_DIST){
    vec3 p=ro+rd*d;
    vec3 n=normal(p);
    float occ=ao(p,n);
    vec3 ld=normalize(vec3(1.,2.,2.));
    float diff=max(dot(n,ld),0.);
    float spec=pow(max(dot(reflect(-ld,n),-rd),0.),32.);
    float rim=pow(1.-max(dot(n,-rd),0.),3.);
    vec3 baseCol=vec3(.05,.4,.9);
    col=baseCol*diff*occ*.8;
    col+=vec3(.4,.8,1.)*spec*occ*.6;
    col+=vec3(.1,.5,1.)*rim*.5;
    float glowDist=map(p+n*.05);
    col+=vec3(.05,.2,.5)*max(0.,-glowDist)*3.;
    col+=vec3(.01,.05,.1)*occ;
  }
  
  float glow=1./(1.+d*d*.08);
  col+=vec3(.02,.05,.15)*glow;
  col=pow(col,vec3(.45));
  fragColor=vec4(col,1);
}