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

// -----------------------------------------------------------------------------
// ⛪ Gothic Cathedral Stained Glass Rosette with Backlit Sunlight Rays
// -----------------------------------------------------------------------------

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.15;

    float r = length(uv);
    float a = atan(uv.y, uv.x);

    // 12-fold gothic rose window symmetry
    float sectors = 12.0;
    float sa = mod(a + 3.14159265 / sectors, 6.2831853 / sectors) - 3.14159265 / sectors;

    // Concentric gothic arcs and petals
    float ring1 = abs(r - 0.22);
    float ring2 = abs(r - 0.42);
    float ring3 = abs(r - 0.62);

    float petal = abs(sin(sa * 6.0) * 0.15 + 0.32 - r);
    float subPetal = abs(cos(sa * 12.0) * 0.08 + 0.52 - r);

    // Dark lead came borders (the metal framing holding the glass)
    float leadLines = smoothstep(0.008, 0.003, min(min(ring1, min(ring2, ring3)), min(petal, subPetal)));
    float outerRim = smoothstep(0.015, 0.0, abs(r - 0.68));
    float totalLead = max(leadLines, outerRim);

    // Stained glass shard coloring (Ruby red, Cobalt blue, Amber gold, Emerald green)
    float cellId = floor(r * 8.0) + floor((a + t * 0.2) * 6.0);
    float hue = fract(cellId * 0.183);

    vec3 glassColor;
    if (hue < 0.28) glassColor = vec3(0.9, 0.05, 0.15); // Ruby red
    else if (hue < 0.55) glassColor = vec3(0.05, 0.35, 0.95); // Deep cobalt
    else if (hue < 0.8) glassColor = vec3(1.0, 0.75, 0.1); // Amber gold
    else glassColor = vec3(0.1, 0.85, 0.4); // Emerald

    // Streaming sunlight god-rays through the window
    float sunRay = pow(max(sin(a * 4.0 + t * 2.0) * 0.5 + 0.5, 0.0), 3.0);
    sunRay += pow(max(cos(a * 7.0 - t * 1.5) * 0.5 + 0.5, 0.0), 4.0);

    vec3 col = glassColor * (1.3 + 0.7 * sunRay);
    // Dark lead came metal
    col = mix(col, vec3(0.04, 0.03, 0.05), totalLead);

    // Outside cathedral stone wall border
    if (r > 0.68) {
        float stone = clamp((r - 0.68) * 4.0, 0.0, 1.0);
        col = mix(col, vec3(0.08, 0.07, 0.09), stone);
    }

    // Solar central beam
    col += vec3(1.0, 0.95, 0.8) * exp(-r * 6.0) * 1.5;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}