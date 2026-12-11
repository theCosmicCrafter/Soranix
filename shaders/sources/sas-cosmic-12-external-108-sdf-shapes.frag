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

float sdCircle(vec2 p, float r) {
    return length(p) - r;
}

float sdBox(vec2 p, vec2 b) {
    vec2 d = abs(p) - b;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

float opSmoothUnion(float d1, float d2, float k) {
    float h = clamp(0.5 + 0.5 * (d2 - d1) / k, 0.0, 1.0);
    return mix(d2, d1, h) - k * h * (1.0 - h);
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / u_resolution.y;
    vec2 circlePos = vec2(sin(u_time), cos(u_time)) * 0.4;
    vec2 boxPos = vec2(cos(u_time * 0.7), sin(u_time * 0.7)) * 0.3;
    float dCircle = sdCircle(uv - circlePos, 0.2);
    float dBox = sdBox(uv - boxPos, vec2(0.2, 0.2));
    float d = opSmoothUnion(dCircle, dBox, 0.1);
    float glow = exp(-10.0 * d);
    vec3 col = vec3(0.1, 0.6, 1.0) * glow;
    vec3 contour = 2.0 * vec3(1.0) * smoothstep(0.1, 0.0, abs(fract(d * 20.0) - 0.5));
    col = mix(col, contour, 0.05);
    fragColor = vec4(col, 1.0);
}