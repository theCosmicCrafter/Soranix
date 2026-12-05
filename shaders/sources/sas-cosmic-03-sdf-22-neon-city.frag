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
// 🌆 Cyberpunk Neon Metropolis - AAA Production GLSL Shader
// -----------------------------------------------------------------------------

float hash(float n) { return fract(sin(n) * 43758.5453123); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

float roadCurve(float z) {
    return sin(z * 0.035) * 6.0 + sin(z * 0.012) * 10.0;
}

vec3 getBuilding(vec2 id) {
    float h = hash2(id);
    float height = 3.5 + h * 11.0;
    if (abs(id.x) < 1.3) return vec3(0.0);
    float w = 0.95 + hash2(id + 17.3) * 0.4;
    return vec3(w, height, h);
}

float sdBox(vec3 p, vec3 b) {
    vec3 d = abs(p) - b;
    return min(max(d.x, max(d.y, d.z)), 0.0) + length(max(d, 0.0));
}

float map(vec3 p, out vec3 hitData) {
    float dStreet = p.y;
    hitData = vec3(0.0);
    float dMin = dStreet;

    vec3 cp = p;
    cp.x -= roadCurve(p.z);

    float spacing = 3.2;
    vec2 id = floor((cp.xz + spacing * 0.5) / spacing);
    vec2 q = mod(cp.xz + spacing * 0.5, spacing) - spacing * 0.5;

    vec3 b = getBuilding(id);
    if (b.y > 0.0) {
        vec3 bSize = vec3(b.x, b.y * 0.5, b.x);
        vec3 bPos = vec3(q.x, cp.y - b.y * 0.5, q.y);
        float dBuilding = sdBox(bPos, bSize);

        if (b.y > 6.5) {
            vec3 spirePos = vec3(q.x, cp.y - b.y - 1.0, q.y);
            float dSpire = sdBox(spirePos, vec3(0.07, 1.0, 0.07));
            dBuilding = min(dBuilding, dSpire);
        }

        if (dBuilding < dMin) {
            dMin = dBuilding;
            hitData = vec3(1.0, b.z, b.y);
        }
    }
    return dMin;
}

vec3 calcNormal(vec3 p) {
    vec3 dummy;
    vec2 e = vec2(0.003, 0.0);
    return normalize(vec3(
        map(p + e.xyy, dummy) - map(p - e.xyy, dummy),
        map(p + e.yxy, dummy) - map(p - e.yxy, dummy),
        map(p + e.yyx, dummy) - map(p - e.yyx, dummy)
    ));
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 2.0;

    float speed = t * 4.5;
    float camZ = speed;
    float camX = roadCurve(camZ);
    float lookZ = camZ + 14.0;
    float lookX = roadCurve(lookZ);

    vec3 ro = vec3(camX, 2.2 + sin(t * 0.3) * 0.25, camZ);
    vec3 ta = vec3(lookX, 2.4 + cos(t * 0.2) * 0.3, lookZ);

    vec3 ww = normalize(ta - ro);
    float roll = (roadCurve(camZ + 3.0) - roadCurve(camZ - 3.0)) * 0.025;
    vec3 up = normalize(vec3(sin(roll), cos(roll), 0.0));
    vec3 uu = normalize(cross(up, ww));
    vec3 vv = cross(ww, uu);
    vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.35 * ww);

    float skyGrad = clamp(rd.y * 1.5 + 0.3, 0.0, 1.0);
    vec3 skyColor = mix(vec3(0.015, 0.02, 0.06), vec3(0.09, 0.015, 0.11), skyGrad);
    
    float horizGlow = exp(-abs(rd.y - 0.05) * 10.0);
    skyColor += vec3(0.45, 0.1, 0.55) * horizGlow * 0.9;
    skyColor += vec3(0.1, 0.45, 0.7) * exp(-abs(rd.y - 0.02) * 18.0) * 0.7;

    vec3 moonDir = normalize(vec3(lookX - camX, 1.2, 10.0));
    float moonDot = dot(rd, moonDir);
    if (moonDot > 0.985) {
        float moonRadius = (moonDot - 0.985) / 0.015;
        vec3 moonColor = mix(vec3(1.0, 0.1, 0.5), vec3(1.0, 0.8, 0.1), moonRadius);
        float moonSlat = step(0.3, fract(rd.y * 55.0));
        skyColor += moonColor * moonSlat * 2.5;
    }
    skyColor += vec3(1.0, 0.2, 0.6) * pow(max(moonDot, 0.0), 32.0) * 0.8;

    vec3 col = skyColor;

    float d = 0.0;
    float maxDist = 80.0;
    vec3 hitData = vec3(0.0);

    for (int i = 0; i < 95; i++) {
        vec3 p = ro + rd * d;
        float dist = map(p, hitData);
        if (dist < 0.003 || d > maxDist) break;
        d += dist * 0.78;
    }

    if (d < maxDist) {
        vec3 p = ro + rd * d;
        vec3 n = calcNormal(p);
        vec3 cp = p;
        cp.x -= roadCurve(p.z);

        if (hitData.x < 0.5) {
            col = vec3(0.012, 0.014, 0.02);
            float laneX = abs(cp.x);
            float dashedLine = step(0.42, fract(cp.z * 0.35)) * step(laneX, 0.045);
            float sideLines = step(abs(laneX - 2.1), 0.055);
            float curbGlow = step(abs(laneX - 2.3), 0.08);

            col += vec3(0.0, 0.95, 1.0) * dashedLine * 2.5;
            col += vec3(1.0, 0.1, 0.6) * sideLines * 2.0;
            col += vec3(0.3, 0.0, 0.6) * curbGlow * 1.0;

            vec3 refDir = reflect(rd, n);
            float fresnel = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);
            
            vec3 reflNeon = vec3(0.0);
            float refZ = cp.z + refDir.z * 18.0;
            reflNeon += vec3(1.0, 0.08, 0.65) * exp(-abs(cp.x - 2.8) * 1.0) * (0.7 + 0.3 * sin(refZ * 0.4 + t));
            reflNeon += vec3(0.0, 0.92, 1.0) * exp(-abs(cp.x + 2.8) * 1.0) * (0.7 + 0.3 * cos(refZ * 0.5 + t));
            reflNeon += vec3(1.0, 0.85, 0.25) * exp(-abs(cp.x) * 1.8) * (0.5 + 0.5 * sin(refZ * 0.8 - t * 2.0));
            col += reflNeon * (0.4 + 0.6 * fresnel);
        } else {
            col = vec3(0.01, 0.012, 0.018);

            vec2 winUV = vec2(cp.x + cp.z, cp.y) * vec2(4.5, 6.0);
            vec2 winId = floor(winUV);
            vec2 winCell = fract(winUV);

            float winRnd = hash2(winId + hitData.y * 123.45);
            float isWin = step(0.22, winCell.x) * step(winCell.x, 0.78) *
                          step(0.22, winCell.y) * step(winCell.y, 0.78);

            if (isWin > 0.5 && winRnd > 0.40) {
                vec3 winCol;
                if (winRnd > 0.84) winCol = vec3(0.15, 0.9, 1.0);
                else if (winRnd > 0.60) winCol = vec3(1.0, 0.84, 0.35);
                else winCol = vec3(1.0, 0.3, 0.7);
                
                float flicker = 0.85 + 0.3 * sin(t * 1.5 + winRnd * 25.0);
                col += winCol * flicker * 1.7;
            }

            if (hitData.y > 0.55 && cp.y > 2.0 && cp.y < 7.5) {
                vec2 signUV = fract(vec2(cp.z * 0.35, cp.y * 0.4));
                float signBox = step(0.08, signUV.x) * step(signUV.x, 0.92) *
                                step(0.08, signUV.y) * step(signUV.y, 0.92);
                
                if (signBox > 0.5) {
                    float scan = sin(cp.y * 35.0 - t * 8.0) * 0.5 + 0.5;
                    float pattern = step(0.4, sin(signUV.x * 20.0) * cos(signUV.y * 20.0 + t));
                    vec3 signCol = (hitData.y > 0.78) ? vec3(1.0, 0.05, 0.65) : vec3(0.0, 1.0, 0.85);
                    col += signCol * (2.4 + 1.8 * scan + pattern * 0.8) * (1.0 + u_bass * 0.9);
                }
            }

            vec2 blockUV = fract(cp.xz / 3.2) - 0.5;
            float cornerStrip = step(0.44, max(abs(blockUV.x), abs(blockUV.y)));
            if (cornerStrip > 0.5 && cp.y < hitData.z) {
                vec3 stripCol = (hitData.y > 0.5) ? vec3(0.0, 0.9, 1.0) : vec3(0.9, 0.1, 0.5);
                col += stripCol * 0.7 * (0.7 + 0.3 * sin(cp.y * 2.0 - t * 4.0));
            }

            if (cp.y > hitData.z - 0.5 && hitData.z > 6.5) {
                float beaconBlink = pow(max(sin(t * 6.0 + hitData.y * 10.0), 0.0), 12.0);
                col += vec3(1.0, 0.05, 0.05) * beaconBlink * 5.0;
            }
        }

        float fogFactor = 1.0 - exp(-d * 0.035);
        vec3 fogColor = mix(vec3(0.06, 0.02, 0.09), vec3(0.02, 0.04, 0.08), clamp(rd.y * 0.5 + 0.5, 0.0, 1.0));
        fogColor += vec3(0.20, 0.03, 0.18) * (0.6 + 0.4 * u_bass);
        col = mix(col, fogColor, fogFactor);
    }

    for (float i = 0.0; i < 8.0; i++) {
        float carSpeed1 = t * 20.0 + i * 13.0;
        float carZ1 = mod(carSpeed1, 90.0) + ro.z - 10.0;
        float carX1 = roadCurve(carZ1) + 1.2 + sin(i * 3.7) * 0.4;
        vec3 carPos1 = vec3(carX1, 0.75 + sin(i * 1.5) * 0.35, carZ1);
        vec3 toCar1 = carPos1 - ro;
        float dCar1 = length(cross(rd, toCar1));
        if (dot(rd, toCar1) > 0.0) {
            float beam1 = 0.045 / (dCar1 + 0.035) * exp(-length(toCar1) * 0.035);
            col += vec3(1.0, 0.06, 0.04) * beam1 * 2.2;
        }

        float carSpeed2 = -t * 22.0 - i * 14.0;
        float carZ2 = mod(carSpeed2, 90.0) + ro.z + 75.0;
        float carX2 = roadCurve(carZ2) - 1.2 - sin(i * 2.3) * 0.4;
        vec3 carPos2 = vec3(carX2, 0.8 + cos(i * 2.1) * 0.4, carZ2);
        vec3 toCar2 = carPos2 - ro;
        float dCar2 = length(cross(rd, toCar2));
        if (dot(rd, toCar2) > 0.0) {
            float beam2 = 0.045 / (dCar2 + 0.035) * exp(-length(toCar2) * 0.035);
            col += vec3(0.35, 0.95, 1.0) * beam2 * 2.4;
        }
    }

    float beamAngle1 = dot(rd, normalize(vec3(sin(t * 0.6) * 0.8, 1.3, cos(t * 0.6) * 0.8)));
    float beamAngle2 = dot(rd, normalize(vec3(cos(t * 0.45 + 2.0) * 0.9, 1.1, sin(t * 0.45 + 2.0) * 0.9)));
    col += vec3(0.0, 0.85, 1.0) * pow(max(beamAngle1, 0.0), 36.0) * 0.8;
    col += vec3(0.95, 0.1, 0.8) * pow(max(beamAngle2, 0.0), 42.0) * 0.7;

    vec2 st = gl_FragCoord.xy / u_resolution;
    col *= 1.0 - dot(st - 0.5, st - 0.5) * 0.6;
    col += (hash2(st + fract(u_time)) - 0.5) * 0.016;

    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}