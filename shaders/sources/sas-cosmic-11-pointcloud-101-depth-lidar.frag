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
    float dist = length(uv);
    float angle = atan(uv.y, uv.x);
    
    // Rotating radar / LiDAR sweep
    float sweepSpeed = u_time * 2.5;
    float sweepAngle = mod(angle - sweepSpeed, 6.2831853);
    float sweepBeam = exp(-sweepAngle * 4.0) * step(0.0, sweepAngle);
    
    // LiDAR Range rings
    float ringLines = smoothstep(0.04, 0.0, abs(fract(dist * 6.0) - 0.05));
    
    // 3D Point cloud grid of LiDAR sensor returns
    vec2 gridUV = uv * 36.0;
    vec2 cellId = floor(gridUV);
    vec2 cellUV = fract(gridUV) - 0.5;
    
    // Procedural terrain elevation scanned by LiDAR
    float elevation = sin(cellId.x * 0.2 + u_time * 0.5) * cos(cellId.y * 0.2 + u_time * 0.3) * 0.5 + 0.5;
    elevation += 0.25 * sin(length(cellId) * 0.3 - u_time * 0.8);
    
    // Point sprite shape
    float pointDist = length(cellUV);
    float pointSize = 0.22 + 0.15 * elevation + u_bass * 0.1;
    float point = smoothstep(pointSize, pointSize * 0.3, pointDist);
    
    // LiDAR false-color elevation palette (blue = low, green = mid, yellow/red = high)
    vec3 lidarColor;
    if (elevation < 0.33) {
        lidarColor = mix(vec3(0.0, 0.2, 1.0), vec3(0.0, 0.9, 0.8), elevation / 0.33);
    } else if (elevation < 0.66) {
        lidarColor = mix(vec3(0.0, 0.9, 0.8), vec3(0.2, 1.0, 0.2), (elevation - 0.33) / 0.33);
    } else {
        lidarColor = mix(vec3(1.0, 0.9, 0.0), vec3(1.0, 0.1, 0.2), (elevation - 0.66) / 0.34);
    }
    
    // Swept phosphor persistence
    float hit = point * (0.25 + 0.75 * sweepBeam);
    
    vec3 col = vec3(0.01, 0.02, 0.04); // Deep night radar background
    col += vec3(0.0, 0.3, 0.4) * ringLines * 0.4; // Concentric range circles
    col += lidarColor * hit * 1.5;
    col += vec3(0.0, 0.8, 1.0) * sweepBeam * 0.15 * exp(-dist * 1.2); // Sweep glow
    
    // Crosshair grid lines
    float crosshair = smoothstep(0.003, 0.0, abs(uv.x)) + smoothstep(0.003, 0.0, abs(uv.y));
    col += vec3(0.0, 0.6, 0.8) * crosshair * 0.25 * step(dist, 0.55);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}