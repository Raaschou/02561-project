struct VSOut {
    @builtin(position) position: vec4f,
    @location(1) distance: f32,
}

struct Uniforms {
    modelViewProjMat: mat4x4f,
    lightViewMat: mat4x4f,
    lightViewProj: mat4x4f,
}

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;
@group(0) @binding(1)
var depthMap: texture_2d<f32>;

@vertex
fn main_vs_depth(@location(0) inPos: vec4f, @location(1) inNormal: vec3f) -> VSOut {
    var vsOut: VSOut;

    // scale vertex along normal
    // scaling to avoid articacts per GPU gems
    let grow = 0.001;
    // assignment to make reference to inPos
    // because += can only be used with ref
    var p = inPos;
    p += vec4f(inNormal * grow, 0);

    vsOut.position = uniforms.modelViewProjMat * p;
    vsOut.distance = length((uniforms.lightViewMat * inPos).xyz);
    return vsOut;
}

@fragment
fn main_fs_depth(in: VSOut) -> @location(0) vec4f {
    return vec4f(in.distance);
}
