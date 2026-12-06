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

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float sdOctahedron(vec3 p, float s) {
    p = abs(p);
    return (p.x + p.y + p.z - s) * 0.57735027;
}

float map(vec3 p, out float isCrystal) {
    // Natural winding cavern
    vec2 path = vec2(sin(p.z * 0.25) * 0.6, cos(p.z * 0.2) * 0.4);
    float cave = 2.4 - length(p.xy - path);
    cave += sin(p.x * 2.5) * cos(p.y * 2.5) * sin(p.z * 2.0) * 0.3;

    // Rich field of giant faceted crystal formations growing from walls
    vec3 cp = p;
    vec3 cId = floor((cp + 1.5) / 3.0);
    vec3 cCell = mod(cp + 1.5, 3.0) - 1.5;
    cCell.xy = rot(cId.z * 1.2 + sin(u_time * 0.5) * 0.2) * cCell.xy;
    cCell.yz = rot(cId.x * 0.8) * cCell.yz;

    float crystal = sdOctahedron(cCell, 0.72 + 0.15 * sin(cId.z + u_time));
    
    // Subterranean water pool
    float water = p.y + 1.15;
    cave = min(cave, water);

    if (crystal < cave) {
        isCrystal = 1.0;
        return crystal;
    }
    isCrystal = 0.0;
    return cave;
}

vec3 calcNormal(vec3 p) {
    float dummy;
    vec2 e = vec2(0.003, 0.0);
    return normalize(vec3(
        map(p + e.xyy, dummy) - map(p - e.xyy, dummy),
        map(p + e.yxy, dummy) - map(p - e.yxy, dummy),
        map(p + e.yyx, dummy) - map(p - e.yyx, dummy)
    ));
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.6;

    float camZ = t * 2.5;
    vec2 camPath = vec2(sin(camZ * 0.25) * 0.6, cos(camZ * 0.2) * 0.4);
    vec3 ro = vec3(camPath, camZ);
    float lookZ = camZ + 4.0;
    vec2 lookPath = vec2(sin(lookZ * 0.25) * 0.6, cos(lookZ * 0.2) * 0.4);
    vec3 ta = vec3(lookPath, lookZ);

    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(vec3(0.0, 1.0, 0.0), ww));
    vec3 vv = cross(ww, uu);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.4 * ww);

    vec3 col = vec3(0.02, 0.01, 0.04);

    float d = 0.0;
    float maxDist = 25.0;
    float isCrystal = 0.0;

    for (int i = 0; i < 85; i++) {
        vec3 p = ro + rd * d;
        float dist = map(p, isCrystal);
        if (dist < 0.002 || d > maxDist) break;
        d += dist * 0.8;
    }

    if (d < maxDist) {
        vec3 p = ro + rd * d;
        vec3 n = calcNormal(p);

        if (isCrystal > 0.5) {
            float fresnel = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);
            vec3 crystalCol = mix(vec3(0.8, 0.1, 1.0), vec3(0.1, 0.9, 1.0), sin(p.z * 0.4) * 0.5 + 0.5);
            vec3 refR = reflect(rd, n);
            float spec = pow(max(dot(refR, normalize(vec3(0.0, 1.0, 1.0))), 0.0), 40.0);
            col = crystalCol * (2.0 + 1.2 * fresnel) + vec3(1.0) * spec * 2.5;
            col *= (1.0 + u_bass * 0.8);
        } else {
            if (p.y < -1.1) {
                col = vec3(0.01, 0.04, 0.08);
                col += vec3(0.7, 0.1, 1.0) * exp(-abs(p.x) * 1.5) * 1.2;
            } else {
                float diff = max(dot(n, normalize(vec3(0.0, 1.0, 0.5))), 0.0);
                col = vec3(0.03, 0.02, 0.04) * (diff * 0.7 + 0.3);
                col += vec3(0.4, 0.1, 0.6) * exp(-d * 0.1);
            }
        }

        float fog = 1.0 - exp(-d * 0.065);
        vec3 fogCol = vec3(0.04, 0.01, 0.07) + vec3(0.15, 0.03, 0.15) * u_bass;
        col = mix(col, fogCol, fog);
    }

    // Floating bioluminescent cave spores
    vec2 moteUV = fract(uv * 16.0 + vec2(t * 0.4, t * 0.2)) - 0.5;
    float mote = smoothstep(0.08, 0.0, length(moteUV));
    float moteRnd = fract(sin(dot(floor(uv * 16.0), vec2(127.1, 311.7))) * 43758.5453);
    if (moteRnd > 0.86) {
        col += vec3(0.2, 0.95, 1.0) * mote * (0.6 + 0.4 * sin(u_time * 3.0 + moteRnd * 10.0));
    }

    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.65;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}