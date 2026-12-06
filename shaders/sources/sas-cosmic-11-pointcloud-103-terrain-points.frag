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
    
    // Perspective 3D ground plane transformation
    float horizon = 0.15;
    if (uv.y > horizon) {
        // Sky with subtle starfield
        vec3 sky = vec3(0.02, 0.03, 0.06);
        float star = step(0.997, fract(sin(dot(floor(uv * 180.0), vec2(12.9898, 78.233))) * 43758.5453));
        sky += vec3(0.8, 0.9, 1.0) * star * (0.6 + 0.4 * sin(u_time * 3.0));
        fragColor = vec4(sky, 1.0);
        return;
    }
    
    float depth = 1.0 / (horizon - uv.y);
    vec2 worldPos = vec2(uv.x * depth * 0.8, depth * 0.8 + u_time * 1.5);
    
    // Terrain point grid
    vec2 gridUV = worldPos * 3.0;
    vec2 cellId = floor(gridUV);
    vec2 cellUV = fract(gridUV) - 0.5;
    
    // 3D elevation heightmap with multiple octaves
    float height = sin(cellId.x * 0.35) * cos(cellId.y * 0.25) * 0.6;
    height += sin(cellId.x * 0.7 + cellId.y * 0.5 + u_time * 0.4) * 0.35;
    height += sin(length(cellId * 0.4) - u_time * 0.8) * 0.2;
    height = height * 0.5 + 0.5; // Normalized [0, 1]
    
    // Point marker on grid
    float d = length(cellUV);
    float pointSize = 0.25 * clamp(1.2 - depth * 0.04, 0.2, 1.2);
    float pointGlow = smoothstep(pointSize, 0.0, d);
    
    // Topographical elevation coloring (valleys: emerald/teal, slopes: gold, peaks: ice white)
    vec3 elevColor;
    if (height < 0.4) {
        elevColor = mix(vec3(0.05, 0.4, 0.3), vec3(0.1, 0.8, 0.5), height / 0.4);
    } else if (height < 0.75) {
        elevColor = mix(vec3(0.1, 0.8, 0.5), vec3(0.95, 0.8, 0.2), (height - 0.4) / 0.35);
    } else {
        elevColor = mix(vec3(0.95, 0.8, 0.2), vec3(0.9, 0.95, 1.0), (height - 0.75) / 0.25);
    }
    
    // Atmosphere depth fog
    float fog = clamp(depth * 0.035, 0.0, 1.0);
    vec3 col = mix(elevColor * (pointGlow * 1.8 + 0.1), vec3(0.02, 0.03, 0.06), fog);
    
    // Subtle elevation contour line highlight
    float contour = smoothstep(0.05, 0.0, abs(fract(height * 6.0) - 0.5) * 2.0);
    col += vec3(0.4, 0.9, 1.0) * contour * pointGlow * 0.5;
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}