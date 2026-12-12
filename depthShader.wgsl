struct VSOut {
    @builtin(position) position: vec4f,
    @location(1) distance: f32,
}

struct Uniforms {
    modelViewProjMat: mat4x4f,
    lightViewMat: mat4x4f,
    lightViewProj: mat4x4f,
    lightPos: vec3f,
}

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;
@group(0) @binding(1)
var depthMap: texture_2d<f32>;
@group(0) @binding(2)
var depthMapSampler: sampler;

/* @vertex
fn main_vs_depth(@location(0) inPos: vec4f) -> @builtin(position) vec4f {
    var vsOut :VSOut;
    
    let worldPos = uniforms.modelViewProjMat * inPos;
    let distance = length(worldPos - vec4f(uniforms.lightPos, 1));
    return uniforms.lightViewProj * worldPos;
} */

@vertex
fn main_vs_depth(@location(0) inPos: vec4f, @location(1) inNormal: vec3f) -> VSOut {
    var vsOut: VSOut;

    let grow = 0.001;
    // scale vertex along normal
    // bias to offset shader from model, I think½
    var p = inPos;
    p += vec4f(inNormal * grow, 0);

    vsOut.position = uniforms.modelViewProjMat * p;
    vsOut.distance = length(uniforms.lightViewProj * inPos);
    return vsOut;
}

@fragment
fn main_fs_depth(in: VSOut) -> @location(0) vec4f {
    return vec4f(vec3f(in.distance), 1);
}
