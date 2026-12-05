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

uniform vec3 u_colorA;
uniform vec3 u_colorB;
uniform vec3 u_pointLight;
uniform float shapeType;
uniform float brightness;
uniform float glow;
 // 0: Mercury, 1: Gas

                in vec3 vNormal;
                in vec3 vWorldPosition;

                void main() {
    vec2 v_uv = gl_FragCoord.xy / u_resolution;
    vec3 vWorldPosition = vec3((v_uv - 0.5) * 2.0, 0.0);
    vec3 vNormal = normalize(vec3((v_uv - 0.5) * 2.0, 1.0));

                    vec3 finalColor;
                    float alpha = 1.0;
                    vec3 viewDir = normalize(vec3(0.0, 0.0, 2.0) - vWorldPosition);

                    if (shapeType == 0.0) { // Mercury Logic
                        // Fresnel effect for metallic rim lighting
                        float fresnel = 1.0 - dot(vNormal, viewDir);
                        fresnel = pow(fresnel, 3.0);
                        
                        // Base color mixed with reflection color from fresnel
                        finalColor = mix(u_colorA, u_colorB, fresnel);

                        // Add a sharp specular highlight for metallic shine
                        vec3 lightDir = normalize(u_pointLight - vWorldPosition);
                        vec3 reflectDir = reflect(-lightDir, vNormal);
                        float spec = pow(max(dot(viewDir, reflectDir), 0.0), 32.0); // 32.0 = shininess
                        finalColor += vec3(1.0) * spec * 1.5; // Bright white highlight

                        // Add audio-reactive pulse
                        finalColor += u_colorB * u_treble * 0.8;

                        // Add glow to the rim
                        float glowAmount = fresnel * glow;
                        finalColor += u_colorB * glowAmount;

                    } else { // Gas Cloud Logic
                        float intensity = 1.3 - dot(vNormal, vec3(0.0, 0.0, 1.0));
                        vec3 baseColor = u_colorA;
                        
                        // Boosted brightness and audio reactivity
                        finalColor = baseColor * intensity * 1.2;
                        finalColor += u_colorB * (u_bass * 1.5 + u_treble * 0.8);

                        // Add glow effect
                        float glowAmount = pow(intensity, 2.0) * glow;
                        finalColor += finalColor * glowAmount;

                        // Calculate transparency
                        alpha = 0.7 - (length(vWorldPosition) / 2.0) * 0.4;
                        alpha = max(alpha, 0.0);
                        alpha = pow(alpha, 1.5); // Softer edge falloff
                        alpha = alpha * (1.0 - u_bass * 0.3); // Thicken with u_bass
                    }
                    
                    fragColor = vec4(finalColor * brightness * 2.0 + vec3(0.05, 0.02, 0.08), 1.0);
                }