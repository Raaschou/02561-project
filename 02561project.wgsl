struct VSOut {
    @builtin(position) position: vec4f,
    @location(0) normal: vec3f,
    @location(1) color: vec4f,
    @location(2) texCoord: vec2f,
    @location(3) worldPos: vec4f,
}

struct Uniforms {
    modelViewProjMat: mat4x4f,
    modelViewMat: mat4x4f,
    lightViewMat: mat4x4f,
    lightViewProjMat: mat4x4f,
    lightPos: vec3f,
}

const k_d: f32 = 0.50;
const L_e: f32 = 1.0;
const L_a: f32 = 0.4;
const shine: f32 = 100.0;
const k_s: f32 = 0.3;
const specularColor: vec3f = vec3f(1.0, 1.0, 1.0);

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;
@group(0) @binding(1)
var depthMap: texture_2d<f32>;
@group(0) @binding(2)
var depthMapSampler: sampler;

@vertex
fn main_vs(
    @location(0) inPos: vec4f,
    @location(1) inNormal: vec3f,
    @location(2) inColor: vec4f,
    @location(3) inCoord: vec2f,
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
    let texCoord = uniforms.lightViewProjMat * vec4f(point, 1.0);
    // get distance from light at entry point

    let d_i = textureLoad(depthMap, vec2i(texCoord.xy), 0).r;
    //let d_i = vec4f(1.0);
    // transform position to light space
    let Plight = uniforms.lightViewMat * vec4f(point, 1.0);
    // distance of this pixel from light (exit)
    let d_o = length(Plight);
    // calculate depth
    let s = d_o - d_i;

    return s;
}

@fragment
fn main_fs(in: VSOut) -> @location(0) vec4f {
    let depth = textureLoad(depthMap, vec2i(in.texCoord), 0).xy;
    let wrap = 0.75;
    let white = vec3f(1.0);
    let red = vec3f(0.75, 0.0, 0.0);

    // Phong implementation from w09p1
    //let color = textureSample(myTexture, mySampler, in.texCoord);
    let color = white;
    let rgb = color.rgb;
    // Phong
    let w_i = normalize(uniforms.lightPos - in.worldPos.xyz);
    let normal = normalize(in.normal);
    let cos_theta = dot(normal, w_i);
    let w_r = normalize(2.0 * (dot(w_i, normal)) * normal - w_i);
    let w_o = normalize(-(in.worldPos.xyz));
    let specular = select(0.0, pow(max(dot(w_r, w_o), 0.0), shine), cos_theta > 0.0);
    let L_phong = k_s * specularColor * L_e * pow(max(dot(w_r, w_o), 0), shine);
    let L_rd = k_d * rgb * L_e * max(cos_theta, 0);
    let L_ra = k_d * rgb * L_a;
    let L_o = L_rd + L_phong + L_ra;

    // Simple Lambertian shading
    let nDotL = dot(uniforms.lightPos, in.normal);
    let diff = nDotL * 0.5 + 0.5;
    let diffuse = max(0, nDotL);
    let scatterColor = vec3f(0.75, 0.05, 0.02);

    let wrapDiffuse = max(0, (nDotL + wrap) / (1 + wrap));
    // Temporary grey coloring, because in.color is 
    // coloring teapot white with no shading
    let grey = vec3f(0.75);

    let s = trace(in.worldPos.xyz);
    let sigma_t = 0.4;
    let eval = exp(-s * sigma_t) * red;
    // apply sss as simple diffuse
    let sss = eval * max(0, -nDotL);
    return vec4f(L_o * white + sss, 1);
}
