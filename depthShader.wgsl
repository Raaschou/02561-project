struct VSOut {
    @builtin(position) position: vec4f,
    @location(1) distance: f32,
}

struct Uniforms {
    model: mat4x4f,
    modelViewMat: mat4x4f,
    lightViewProj: mat4x4f,
    lightPos: vec3f,
}

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;
@group(0) @binding(1)
var depthMap: texture_2d<f32>;
@group(0) @binding(2)
var depthMapSampler: sampler;

@vertex
fn main_vs_depth(@location(0) inPos: vec4f) -> @builtin(position) vec4f {
    let worldPos = uniforms.model * inPos;

    return uniforms.lightViewProj * worldPos;
}
/* @vertex
fn main_vs_depth(@location(0) inPos: vec4f) -> VSOut {
    var vsOut: VSOut;
    vsOut.distance = length(uniforms.modelViewMat * inPos);
    vsOut.position = uniforms.lightViewProj * uniforms.modelViewMat * inPos;
    return vsOut;
} */

@fragment
fn main_fs_depth(in: VSOut) -> @location(0) vec4f {
    return vec4f(in.distance);
}
