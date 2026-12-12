struct VSOut {
    @builtin(position) position: vec4f,
    @location(0) normal: vec3f,
    @location(1) color: vec4f,
    @location(2) texCoord: vec2f,
}

struct Uniforms {
    modelViewProjMat: mat4x4f,
    modelViewMat: mat4x4f,
    lightViewMat: mat4x4f,
    lightViewProjMat: mat4x4f,
    lightPos: vec3f,
}

struct A2V {
    pos: vec4f,
    normal: vec3f,
}
struct V2F {
    hpos: vec4f,
    dist: f32,
}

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
    return vsOut;
}

// 16.4 from GPU Gems
fn trace(point: vec3f, depthMatrix: texture_2d<f32>) -> f32 {
    let texCoord = uniforms.lightViewProjMat * vec4f(point, 1.0);
    // get distance from light at entry point
    let ndc = texCoord.xyz / texCoord.w;
    let uv = ndc.xy * 0.5 + 0.5;
    let d_i = textureLoad(depthMatrix, vec2<i32>(uv), 0).r;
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
    // Simple Lambertian shading
    let nDotL = dot(uniforms.lightPos, in.normal);
    let diff = nDotL * 0.5 + 0.5;
    let diffuse = max(0, nDotL);
    let scatterColor = vec3f(0.15, 0.0, 0.0);

    let wrapDiffuse = max(0, (nDotL + wrap) / (1 + wrap));
    // Temporary grey coloring, because in.color is 
    // coloring teapot white with no shading
    let grey = vec3f(0.75);

    let s = trace(in.position.xyz, depthMap);
    let albedo = 0.75;
    let eval = exp(-s * albedo);
    return vec4f(vec3f(s), 1);
    return vec4f(grey * wrapDiffuse + scatterColor, 1);
}
