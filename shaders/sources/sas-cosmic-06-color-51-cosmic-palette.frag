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
// 🌈 Scientific Optical Dispersion & Solar Absorption Spectrum (380nm - 750nm)
// -----------------------------------------------------------------------------

// Accurate wavelength to RGB approximation (380nm - 750nm)
vec3 wavelengthToRGB(float wl) {
    float r = 0.0, g = 0.0, b = 0.0;
    if (wl >= 380.0 && wl < 440.0) {
        r = -(wl - 440.0) / (440.0 - 380.0);
        b = 1.0;
    } else if (wl >= 440.0 && wl < 490.0) {
        g = (wl - 440.0) / (490.0 - 440.0);
        b = 1.0;
    } else if (wl >= 490.0 && wl < 510.0) {
        g = 1.0;
        b = -(wl - 510.0) / (510.0 - 490.0);
    } else if (wl >= 510.0 && wl < 580.0) {
        r = (wl - 510.0) / (580.0 - 510.0);
        g = 1.0;
    } else if (wl >= 580.0 && wl < 645.0) {
        r = 1.0;
        g = -(wl - 645.0) / (645.0 - 580.0);
    } else if (wl >= 645.0 && wl <= 750.0) {
        r = 1.0;
    }
    
    // Intensity factor near vision limits
    float factor = 1.0;
    if (wl < 420.0) factor = 0.3 + 0.7 * (wl - 380.0) / (420.0 - 380.0);
    else if (wl > 700.0) factor = 0.3 + 0.7 * (750.0 - wl) / (750.0 - 700.0);
    
    return vec3(r, g, b) * factor;
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float t = u_time * 0.4;
    
    vec3 col = vec3(0.012, 0.015, 0.025);
    
    // Spectrum ribbon coordinates
    vec2 specUV = uv;
    specUV.y += sin(specUV.x * 3.0 + t) * 0.08; // Gentle harmonic wave
    
    float ribbonWidth = 0.32;
    if (abs(specUV.y) < ribbonWidth) {
        // Map X coordinate to wavelength range: 380 nm to 750 nm
        float wl = mix(380.0, 750.0, clamp(specUV.x * 0.9 + 0.5, 0.0, 1.0));
        vec3 spectralColor = wavelengthToRGB(wl);
        
        // Fraunhofer absorption dark lines (atomic absorption lines)
        // H-alpha: 656.3nm, Sodium D: 589.3nm, H-beta: 486.1nm, H-gamma: 434.0nm
        float absorption = 1.0;
        absorption *= smoothstep(0.8, 3.5, abs(wl - 656.3)); // Hydrogen alpha
        absorption *= smoothstep(0.8, 3.5, abs(wl - 589.3)); // Sodium D lines
        absorption *= smoothstep(0.8, 3.5, abs(wl - 486.1)); // Hydrogen beta
        absorption *= smoothstep(0.8, 3.5, abs(wl - 434.0)); // Hydrogen gamma
        absorption *= smoothstep(0.8, 3.5, abs(wl - 517.5)); // Magnesium b
        
        // Ribbon edge soft falloff
        float edge = smoothstep(ribbonWidth, ribbonWidth * 0.7, abs(specUV.y));
        col += spectralColor * absorption * edge * 1.8;
    }
    
    // Incident white light beam hitting prism on the left
    if (uv.x < -0.55 && abs(uv.y - 0.15) < 0.02) {
        col += vec3(1.0, 0.98, 0.95) * 2.5;
    }
    
    // Prism triangular crystal refraction boundary
    vec2 pPrism = uv + vec2(0.55, -0.1);
    float dPrism = max(abs(pPrism.x) * 0.866 + pPrism.y * 0.5, -pPrism.y) - 0.15;
    if (abs(dPrism) < 0.008) {
        col += vec3(0.6, 0.85, 1.0) * 1.5; // Glass reflection edge
    }
    
    // Viewport glow multiplier
    float glow = u_intensity > 0.0 ? u_intensity : 1.0;
    col *= (0.85 + 0.35 * glow);
    
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}