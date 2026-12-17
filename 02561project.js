window.onload = function () { main(); }

async function main() {

    // Get the context and devices
    const canvas = document.querySelector("canvas");

    const adapter = await navigator.gpu.requestAdapter();

    const device = await adapter.requestDevice();

    const context = canvas.getContext("webgpu");

    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();

    context.configure({ device: device, format: canvasFormat });

    const orbitButton = document.getElementById("orbit")

    // Get jade texture

    let filename = "../textures/jade.jpg";
    const response = await fetch(filename);
    const blob = await response.blob();
    const jadeImg = await createImageBitmap(blob, { colorSpaceConversion: "none" });

    // Setup obj using OBJParser instead of subdivider
    const obj_filename = "../3d_models/utah_teapot.obj";
    const obj = await readOBJFile(obj_filename, 1, true);



    const objVertices = obj.vertices;
    const flatObjVertices = flatten(objVertices);

    const objIndices = obj.indices;
    const flatObjIndices = flatten(objIndices);

    const objNormals = obj.normals;
    const flatObjNormals = flatten(objNormals);

    const objColors = obj.colors;
    const flatObjColors = flatten(objColors)

    const objTexCoords = obj.texCoords
    const flatTexCoords = flatten(objTexCoords)
    //const flatTexCoords = new Float32Array(1)

    const objPosBuffer = device.createBuffer({
        label: "positions buffer",
        size: flatObjVertices.byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });


    const objPosBufferLayout = {
        label: "pos buffer layout",
        arrayStride: sizeof["vec4"],
        attributes: [{
            format: "float32x4",
            offset: 0,
            shaderLocation: 0,
        }]
    };
    const objNormalBuffer = device.createBuffer({
        label: "obj normal buffer",
        size: flatObjNormals.byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });

    const objNormalBufferLayout = {
        arrayStride: sizeof['vec4'],
        attributes: [{
            format: 'float32x4',
            offset: 0,
            shaderLocation: 1,
        }]
    }

    const objColorBuffer = device.createBuffer({
        label: "positions buffer",
        size: flatObjVertices.byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });


    const objColorBufferLayout = {
        label: "pos buffer layout",
        arrayStride: sizeof["vec4"],
        attributes: [{
            format: "float32x4",
            offset: 0,
            shaderLocation: 2,
        }]
    };


    const objIndexBuffer = device.createBuffer({
        label: "index buffer",
        size: objIndices.byteLength,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    })



    const texCoordBuffer = device.createBuffer({
        label: "texture buffer",
        size: flatTexCoords.byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    })

    const texCoordBufferLayout = {
        label: "texture buffer layout",
        arrayStride: sizeof["vec3"],
        attributes: [{
            format: "float32x3",
            offset: 0,
            shaderLocation: 3,
        }]
    }

    device.queue.writeBuffer(objPosBuffer, 0, flatObjVertices);
    device.queue.writeBuffer(objNormalBuffer, 0, flatObjNormals);
    device.queue.writeBuffer(objIndexBuffer, 0, objIndices);
    device.queue.writeBuffer(texCoordBuffer, 0, flatTexCoords)



    // Import wgsl files
    const wgslfile = document.getElementById("wgsl").src;
    const wgslcode = await fetch(wgslfile, { cache: "reload" }).then(r => r.text());
    const wgsl = device.createShaderModule({ code: wgslcode });

    const depthFile = document.getElementById("depth").src;
    const depthCode = await fetch(depthFile, { cache: "reload" }).then(r => r.text());
    const depthWgsl = device.createShaderModule({ code: depthCode });


    const bindGroupLayout = device.createBindGroupLayout({
        entries: [
            { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} },
            { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
            { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
            { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
        ],
    });

    const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] });

    const pipeline = device.createRenderPipeline({
        label: "pipeline",
        layout: pipelineLayout,
        vertex: {
            module: wgsl,
            entryPoint: 'main_vs',
            buffers: [
                objPosBufferLayout,
                objNormalBufferLayout,
                objColorBufferLayout,
                texCoordBufferLayout
            ],
        },
        fragment: {
            module: wgsl,
            entryPoint: 'main_fs',
            targets: [{ format: canvasFormat }],
        },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: 'less',
            format: 'depth24plus'
        },
        primitive: {
            topology: 'triangle-list',
            frontFace: "ccw",
            cullMode: "back",
        },
        multisample: { count: 4 },
    });

    // Depth specific pipeline and layout
    const depthBindGroupLayout = device.createBindGroupLayout({
        entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: {}, },],
    });


    const depthPipelineLayout = device.createPipelineLayout({
        bindGroupLayouts: [depthBindGroupLayout],
    });
    const depthPipeline = device.createRenderPipeline({
        label: "depthPipeline",
        layout: depthPipelineLayout,
        vertex: {
            module: depthWgsl,
            entryPoint: 'main_vs_depth',
            buffers: [
                objPosBufferLayout,
                objNormalBufferLayout
            ],
        },
        fragment: {
            module: depthWgsl,
            entryPoint: 'main_fs_depth',
            targets: [{ format: "r32float" }],
        },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: 'less',
            format: "depth32float"
        },
        primitive: {
            topology: 'triangle-list',
            frontFace: "ccw",
            cullMode: "back",
        },
    });

    const canvasTexture = context.getCurrentTexture();

    const depthTexture = device.createTexture({
        label: "Depth texture",
        size: [canvas.width, canvas.height],
        format: 'depth24plus',
        sampleCount: 4,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });


    const msaaTexture = device.createTexture({
        label: "msaa texture",
        size: [canvas.width, canvas.height],
        format: canvasTexture.format,
        sampleCount: 4,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    // Seperate depth map, depth texture is used for culling
    const depthMap = device.createTexture({
        label: "Depth map",
        size: [canvas.width, canvas.height],
        format: 'r32float',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });

    depthMap.sampler = device.createSampler({
        label: "depthMap sampler",
    });

    const depthPassTexture = device.createTexture({
        label: "Depth map tex",
        size: [canvas.width, canvas.height],
        format: 'depth32float',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });


    let jadeTex = device.createTexture({
        size: [jadeImg.width, jadeImg.height, 1],
        format: "rgba8unorm",
        mipLevelCount: numMipLevels(jadeImg.width, jadeImg.height),
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT
    });

    device.queue.copyExternalImageToTexture(
        { source: jadeImg, flipY: false },
        { texture: jadeTex },
        { width: jadeImg.width, height: jadeImg.height },
    );

    generateMipmap(device, jadeTex);

    let jadeSampler = device.createSampler({
        label: "Texture sampler",
        addressModeU: "repeat",
        addressModeV: "repeat",
        minFilter: "nearest",
        magFilter: "nearest",
        mipmapFilter: "linear",
    });


    const uniformBufferSize = (4 * 16) * 4 + 4 * 4 * 2; // 4x4 matrix * 4 + vec3 * 2

    const eyeUniBuffer = device.createBuffer({
        size: uniformBufferSize,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const eyeBindGroup = device.createBindGroup({
        label: "eye bindgroup",
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            {
                binding: 0,
                resource: { buffer: eyeUniBuffer },
            },
            {
                binding: 1,
                resource: depthMap.createView()
            },
            {
                binding: 2,
                resource: jadeTex.createView()
            },
            {
                binding: 3,
                resource: jadeSampler
            },
        ],
    });

    const depthUniBuffer = device.createBuffer({
        size: uniformBufferSize,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const depthBindGroup = device.createBindGroup({
        label: "depth bindgroup",
        layout: depthPipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: depthUniBuffer } }],
    });

    let orbitAngle = 0;
    const radius = 7;
    const eyeHeight = 3;
    // Camera, matrix etc. setup
    const aspect = canvas.width / canvas.height
    const upVec = vec3(0.0, 1.0, 0.0)
    let eye = vec3(radius * Math.sin(orbitAngle), eyeHeight, radius * Math.cos(orbitAngle))
    const lookAtPoint = vec3(0.0, 0.0, 0.0);

    let viewMatrix = lookAt(eye, lookAtPoint, upVec)
    let projectionMatrix = perspective(90.0, aspect, 0.1, 100.0)
    let modelViewProjectionMatrix = mat4();
    let transformationMatrix = mult(projectionMatrix, mult(viewMatrix, modelViewProjectionMatrix))

    // Setup point light and matrices
    let pointLight = vec3(0.5, eyeHeight, -15);
    // Approximate center of mass, maybe, who knows
    const lightTarget = vec3(0, 0.5, 0.0);

    let lightView = lookAt(pointLight, lightTarget, upVec)

    let lightViewProj = mult(projectionMatrix, lightView)

    // Set uniform data
    const uniformArraySize = 16 + 16 + 16 + 16 + 3 + 3  // 4x4 * 4 + 1*3 * 2
    const mat4Length = flatten(mat4()).length
    const vec3length = flatten(vec3()).length

    let eyeData = new Float32Array(uniformArraySize);
    eyeData.set(flatten(transformationMatrix));
    eyeData.set(flatten(viewMatrix), mat4Length);
    eyeData.set(flatten(lightView), mat4Length * 2);
    eyeData.set(flatten(lightViewProj), mat4Length * 3);
    eyeData.set(flatten(pointLight), mat4Length * 4);
    eyeData.set(flatten(eye), mat4Length * 4 + vec3length)

    let depthData = new Float32Array(uniformArraySize);
    depthData.set(flatten(transformationMatrix));
    depthData.set(flatten(lightView), mat4Length);
    depthData.set(flatten(lightViewProj), mat4Length * 2);

    device.queue.writeBuffer(eyeUniBuffer, 0, eyeData);
    device.queue.writeBuffer(depthUniBuffer, 0, depthData);


    let orbiting = false

    orbitButton.addEventListener("click", function () {
        orbiting = !orbiting
        requestAnimationFrame(animate)
    })

    function animate() {
        // Recalculate matrices
        eye = vec3(radius * Math.sin(orbitAngle), eyeHeight, radius * Math.cos(orbitAngle))
        viewMatrix = lookAt(eye, lookAtPoint, upVec);
        transformationMatrix = mult(projectionMatrix, mult(viewMatrix, modelViewProjectionMatrix))

        // Update uniform data
        eyeData.set(flatten(transformationMatrix));
        eyeData.set(flatten(viewMatrix), mat4Length);
        eyeData.set(flatten(eye), mat4Length * 4 + vec3length)

        //depthData.set(flatten(transformationMatrix));
        depthData.set(flatten(transformationMatrix));
        depthData.set(flatten(lightView), mat4Length);
        depthData.set(flatten(lightViewProj), mat4Length * 2);

        if (orbiting) {
            orbitAngle += 0.01

            device.queue.writeBuffer(eyeUniBuffer, 0, eyeData);
            device.queue.writeBuffer(depthUniBuffer, 0, depthData);

            requestAnimationFrame(animate)
        } else {
            device.queue.writeBuffer(eyeUniBuffer, 0, eyeData);
            device.queue.writeBuffer(depthUniBuffer, 0, depthData);

        }
        render()
    }

    function render() {
        const encoder = device.createCommandEncoder();
        const depthPass = encoder.beginRenderPass({
            label: "Depth pass",
            colorAttachments: [{
                view: depthMap.createView(),
                label: "depth color att.",
                loadOp: "clear",
                storeOp: "store",
            }],
            depthStencilAttachment: {
                view: depthPassTexture.createView(),
                depthClearValue: 1.0,
                depthLoadOp: 'clear',
                depthStoreOp: 'store',
            },
        })
        depthPass.setPipeline(depthPipeline);
        depthPass.setVertexBuffer(0, objPosBuffer);
        depthPass.setVertexBuffer(1, objNormalBuffer);
        depthPass.setIndexBuffer(objIndexBuffer, 'uint32');
        depthPass.setBindGroup(0, depthBindGroup);

        depthPass.drawIndexed(objIndices.length);
        depthPass.end();

        const pass = encoder.beginRenderPass({
            label: "render pass",
            colorAttachments: [{
                view: msaaTexture.createView(),
                resolveTarget: context.getCurrentTexture().createView(),
                loadOp: "clear",
                clearValue: [0.5, 0.5, 0.5, 1.0],
                storeOp: "store",
            }],
            depthStencilAttachment: {
                view: depthTexture.createView(),
                depthLoadOp: "clear",
                depthClearValue: 1.0,
                depthStoreOp: "store",
            }
        });

        pass.setPipeline(pipeline);
        pass.setVertexBuffer(0, objPosBuffer);
        pass.setVertexBuffer(1, objNormalBuffer);
        pass.setVertexBuffer(2, objColorBuffer);
        pass.setVertexBuffer(3, texCoordBuffer)
        pass.setBindGroup(0, eyeBindGroup);
        pass.setIndexBuffer(objIndexBuffer, 'uint32');

        pass.drawIndexed(objIndices.length);
        //pass.draw(positions.length);
        pass.end();
        device.queue.submit([encoder.finish()]);

    }
    render()
}   