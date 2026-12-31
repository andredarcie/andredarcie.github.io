// Screen-space line coverage for the curved world. Derivatives keep strokes
// steady as the runner moves, even when the geometry tilts away from the camera.
export const wire = `
  uniform float uDpr, uLineGain;
  uniform vec3 uFog, uRoad, uSkyMid, uCyan, uNeon, uGold;

  float stroke(float value, float width) {
    float px = abs(value) / max(length(vec2(dFdx(value),dFdy(value))), .000001);
    return 1. - smoothstep(max(0.,width*uDpr*.5-.6),width*uDpr*.5+.6,px);
  }

  float repeatStroke(float value, float width) {
    float rate = max(length(vec2(dFdx(value),dFdy(value))), .000001);
    float px = abs(fract(value+.5)-.5) / rate;
    float fade = 1. - smoothstep(.14,.45,rate);
    return fade * (1.-smoothstep(max(0.,width*uDpr*.5-.6),width*uDpr*.5+.6,px));
  }

  // Blend the road, water and distant edges into the same changing horizon.
  vec3 haze(vec3 color, float metres) {
    return mix(color, uFog, smoothstep(8.,190.,metres));
  }
`
