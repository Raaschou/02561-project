struct VSOut {
    @builtin(position) position: vec4f,
    @location(0) normal: vec3f,
    @location(1) color: vec4f,
    @location(2) texCoord: vec3f,
    @location(3) worldPos: vec4f,
}

struct Uniforms {
    modelViewProjMat: mat4x4f,
    modelViewMat: mat4x4f,
    lightViewMat: mat4x4f,
    lightViewProjMat: mat4x4f,
    lightPos: vec3f,
    cameraPos: vec3f,
}

const k_d: f32 = 0.50;
const L_e: f32 = 1.0;
const L_a: f32 = 0.4;
const shine: f32 = 100.0;
const k_s: f32 = 0.3;
const specularColor: vec3f = vec3f(1.0, 1.0, 1.0);
const white: vec3f = vec3f(1.0);
const red: vec3f = vec3f(0.75, 0.0, 0.0);
const jade: vec3f = vec3f(0, 0.659, 0.42);
const light_jade: vec3f = vec3f(0, 0.961, 0.612);

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;
@group(0) @binding(1)
var depthMap: texture_2d<f32>;
@group(0) @binding(2)
var jadeTex: texture_2d<f32>;
@group(0) @binding(3)
var jadeSampler: sampler;

@vertex
fn main_vs(
    @location(0) inPos: vec4f,
    @location(1) inNormal: vec3f,
    @location(2) inColor: vec4f,
    @location(3) inCoord: vec3f,
) -> VSOut {
    var vsOut: VSOut;

    vsOut.position = uniforms.modelViewProjMat * inPos;
    vsOut.normal = inNormal;
    vsOut.color = inColor;
    vsOut.texCoord = inCoord;

    // Model mat is identity matrix
    vsOut.worldPos = inPos;
    return vsOut;
}

// 16.4 from GPU Gems
fn trace(point: vec3f) -> f32 {
    let clip = uniforms.lightViewProjMat * vec4f(point, 1.0);
    let ndc = clip.xyz / clip.w;
    // Transform from webgpu coordiantes -1,1 to 0,1
    // and flip y of texture
    let uv = vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);

    let pixel = vec2i(uv * vec2f(textureDimensions(depthMap)));

    // Light in
    let d_i = textureLoad(depthMap, pixel, 0).r;

    let Plight = uniforms.lightViewMat * vec4f(point, 1.0);
    // Light out
    let d_o = length(Plight.xyz);

    let s = d_o - d_i;

    return s;
}

@fragment
fn main_fs(in: VSOut) -> @location(0) vec4f {
    // Phong implementation from w09p1
    let color = textureSample(jadeTex, jadeSampler, in.texCoord.xy);
    let rgb = color.rgb;
    // Phong
    let w_i = normalize(uniforms.lightPos - in.worldPos.xyz);
    let w_o = normalize(uniforms.cameraPos - in.worldPos.xyz);
    let nDotL = dot(normalize(in.normal), w_i);
    let normal = normalize(in.normal);
    let cos_theta = dot(normal, w_i);
    let w_r = normalize(2.0 * (dot(w_i, normal)) * normal - w_i);

    // Make hightlight conditional, so it isn't drawn in "shadow"
    let specular = select(0.0, pow(max(dot(w_r, w_o), 0.0), shine), cos_theta > 0.0);
    let L_phong = k_s * specularColor * L_e * specular;
    let L_rd = k_d * rgb * L_e * max(cos_theta, 0);
    let L_ra = k_d * rgb * L_a;
    let L_o = L_rd + L_phong + L_ra;

    // Distance from light in to light out
    let s = trace(in.worldPos.xyz);

    // Extinction coeff
    let sigma_t = 0.3;
    let albedo = vec3f(0.5);
    let sss = exp(-s * sigma_t) * albedo * light_jade;

    return vec4f(L_o * color.rgb + sss, 1);
}
