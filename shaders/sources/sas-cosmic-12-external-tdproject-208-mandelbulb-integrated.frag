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

uniform vec2 u_mouse;
uniform float u_intensity;



// -----------------------------------------------------------------------------
// 🎛️ TouchDesigner Kinetic Isometric Voxel Matrix (TD-208)
// -----------------------------------------------------------------------------

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.8;
    
    // Isometric grid coordinate transform
    vec2 iso = vec2(uv.x * 1.732 - uv.y, uv.x * 1.732 + uv.y) * 4.0;
    vec2 id = floor(iso);
    vec2 gv = fract(iso) - 0.5;
    
    // Kinetic voxel heights pulsing to frequency
    float distFromCenter = length(id);
    float height = sin(distFromCenter * 0.6 - t * 2.0) * 0.5 + 0.5;
    height = pow(height, 2.5);
    
    // Voxel top face highlight
    float box = max(abs(gv.x), abs(gv.y));
    float border = smoothstep(0.44, 0.48, box);
    
    vec3 voxelCol = mix(vec3(0.08, 0.4, 0.8), vec3(1.0, 0.15, 0.5), height);
    vec3 col = voxelCol * (height * 1.8 + 0.2);
    col += vec3(0.2, 0.9, 1.0) * border * 1.2;
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}