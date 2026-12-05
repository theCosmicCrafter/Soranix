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
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.4;
    
    vec3 col = vec3(0.015, 0.01, 0.03); // Deep cyber background
    
    // Multi-layer neon point cloud in 3D perspective
    for (float layer = 1.0; layer <= 4.0; layer += 1.0) {
        float speed = t * (0.25 + layer * 0.12);
        vec2 p = uv * (4.0 + layer * 3.5);
        p += vec2(sin(speed + layer * 1.5), cos(speed * 0.8 + layer * 1.1));
        
        vec2 gridId = floor(p);
        vec2 gv = fract(p) - 0.5;
        
        // Random offset for each point in grid cell
        vec2 randOffset = vec2(
            fract(sin(dot(gridId + layer * 31.17, vec2(127.1, 311.7))) * 43758.5453) - 0.5,
            fract(sin(dot(gridId + layer * 73.91, vec2(269.5, 183.3))) * 43758.5453) - 0.5
        ) * 0.7;
        
        vec2 pointPos = gv - randOffset;
        float d = length(pointPos);
        
        // Neon point core + soft bloom glow
        float pointGlow = 0.032 / (d + 0.007);
        pointGlow = smoothstep(0.0, 1.0, pointGlow * 0.22);
        
        // Audio pulse & sparkle
        float sparkle = sin(u_time * 4.0 + dot(gridId, vec2(1.1, 2.3))) * 0.5 + 0.5;
        pointGlow *= (0.7 + 0.5 * sparkle + u_bass * 0.6);
        
        // Vibrant neon electric palette (cyan, hot magenta, electric purple, neon amber)
        float hue = fract(layer * 0.27 + dot(gridId, vec2(0.13, 0.17)) + u_time * 0.06);
        vec3 neonColor = 0.5 + 0.5 * cos(6.28318 * (hue + vec3(0.0, 0.33, 0.67)));
        neonColor = mix(neonColor, vec3(0.0, 1.0, 0.9), 0.35); // Boost electric cyan
        
        col += neonColor * pointGlow * (1.1 / layer);
    }
    
    // Vignette
    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.7;
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}