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

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec2 pos = vec2(
        0.5 + 0.3 * sin(u_time * 0.7),
        0.5 + 0.3 * cos(u_time * 0.5)
    );
    pos += vec2(u_bass, u_mid) * 0.3;
    float dist = distance(uv, pos);
    float r = smoothstep(0.2, 0.03, dist);
    float g = smoothstep(0.4, 0.05, dist);
    float b = smoothstep(0.1, 0.02, dist);
    fragColor = vec4(r, g, b, 1.0);
}