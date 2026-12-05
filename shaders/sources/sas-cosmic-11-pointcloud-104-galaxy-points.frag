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
    float t = u_time * 0.15;
    
    float r = length(uv);
    float angle = atan(uv.y, uv.x);
    
    vec3 col = vec3(0.005, 0.007, 0.015); // Deep cosmological void
    
    // Glowing Galactic Core
    float coreGlow = 0.045 / (r + 0.03);
    col += vec3(1.0, 0.85, 0.6) * coreGlow * (0.8 + 0.3 * u_bass);
    
    // Logarithmic spiral arms with point cloud stars
    for (float arm = 0.0; arm < 2.0; arm += 1.0) {
        float armAngle = angle + arm * 3.14159265 - t;
        float spiralR = exp(armAngle * 0.3) * 0.08;
        
        // Distance to spiral arm center
        float distToArm = abs(r - spiralR);
        float armGlow = exp(-distToArm * 12.0);
        
        // Stellar points along spiral arms
        vec2 grid = vec2(armAngle * 4.0, r * 28.0);
        vec2 cellId = floor(grid);
        vec2 gv = fract(grid) - 0.5;
        
        float starHash = fract(sin(dot(cellId, vec2(127.1, 311.7))) * 43758.5453);
        vec2 starPos = gv - (vec2(starHash, fract(starHash * 13.37)) - 0.5) * 0.8;
        float starDist = length(starPos);
        
        // Star sparkle & magnitude
        float starBrightness = 0.025 / (starDist + 0.015);
        starBrightness *= smoothstep(0.6, 0.0, distToArm);
        starBrightness *= (0.6 + 0.4 * sin(u_time * 3.0 + starHash * 6.28));
        
        // Star colors: young blue giants along arms, golden old stars near core
        vec3 starColor = mix(vec3(0.4, 0.7, 1.0), vec3(1.0, 0.8, 0.5), smoothstep(0.4, 0.05, r));
        col += starColor * starBrightness * 1.3;
        col += vec3(0.2, 0.15, 0.4) * armGlow * 0.12; // Nebular dust lane
    }
    
    // Outer halo star particles
    vec2 haloGrid = uv * 32.0;
    vec2 haloId = floor(haloGrid);
    vec2 haloCell = fract(haloGrid) - 0.5;
    float haloHash = fract(sin(dot(haloId, vec2(269.5, 183.3))) * 43758.5453);
    if (haloHash > 0.92) {
        float haloStar = smoothstep(0.18, 0.0, length(haloCell));
        col += vec3(0.8, 0.85, 1.0) * haloStar * (0.3 + 0.7 * sin(u_time * 2.0 + haloHash * 10.0));
    }
    
    // Vignette
    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.65;
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}