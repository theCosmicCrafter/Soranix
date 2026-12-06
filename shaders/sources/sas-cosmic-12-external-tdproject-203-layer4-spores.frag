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

// ============================================================================
// Layer 4: Foreground Spores (Transparent Background)
// ============================================================================




float hash1(float n) {
    return fract(sin(n * 127.1) * 43758.5453);
}

vec3 paletteColor(float t) {
    vec3 a = vec3(0.5, 0.5, 0.6);
    vec3 b = vec3(0.5, 0.4, 0.5);
    vec3 c = vec3(1.0, 1.0, 1.0);
    vec3 d = vec3(0.3, 0.2, 0.8);
    return a + b * cos(6.28318 * (c * t + d));
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;
    
    vec3 col = vec3(0.0);
    float alpha = 0.0;

    for(float i = 0.0; i < 3.0; i++) {
        vec2 st = uv * (3.0 + i * 2.0);
        
        float timeOffset = u_time * (0.1 + i * 0.05);
        st.x += sin(timeOffset + st.y * 2.0);
        st.y += cos(timeOffset + st.x * 2.0);
        
        vec2 id = floor(st);
        vec2 f = fract(st) - 0.5;
        
        float rnd = hash1(id.x * 12.3 + id.y * 45.6 + i);
        
        float size = 0.05 + rnd * 0.1;
        float blur = 0.05 + i * 0.1; 
        
        float shape = smoothstep(size + blur, size, length(f));
        
        float shimmer = 0.5 + 0.5 * sin(u_time * 3.0 + rnd * 10.0 + u_treble * 5.0);
        
        vec3 particleCol = paletteColor(rnd + u_time * 0.1);
        float intensity = shape * shimmer * (0.5 + u_mid * 0.5);
        
        col += particleCol * intensity;
        alpha += intensity;
    }

    alpha = clamp(alpha, 0.0, 1.0);

    fragColor = vec4(col, alpha);
}