const maxSide=640

async function jpeg(canvas){
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.65))
  if(!blob||blob.size>140000)return null
  return new Promise(resolve=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>resolve(null)
    reader.readAsDataURL(blob)
  })
}

function thumbnail(width,height){
  const scale=Math.min(1,maxSide/Math.max(width,height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(width*scale))
  canvas.height=Math.max(1,Math.round(height*scale))
  return canvas
}

export async function posterImage(poster){
  await poster.decode()
  const canvas=thumbnail(poster.naturalWidth,poster.naturalHeight)
  canvas.getContext('2d').drawImage(poster,0,0,canvas.width,canvas.height)
  return jpeg(canvas)
}

export async function forestImage(gl){
  const canvas=thumbnail(gl.drawingBufferWidth,gl.drawingBufferHeight)
  const {width,height}=canvas
  const framebuffer=gl.createFramebuffer(),color=gl.createRenderbuffer(),buffer=gl.createBuffer()
  let fence
  try{
    // At the end of the forest draw, Three.js is back on the default framebuffer.
    // Flip in the blit so the JPEG has top-down rows.
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,framebuffer)
    gl.bindRenderbuffer(gl.RENDERBUFFER,color)
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,width,height)
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,color)
    gl.blitFramebuffer(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,0,height,width,0,gl.COLOR_BUFFER_BIT,gl.LINEAR)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,framebuffer)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer)
    gl.bufferData(gl.PIXEL_PACK_BUFFER,width*height*4,gl.STREAM_READ)
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,0)
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  }finally{
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.bindRenderbuffer(gl.RENDERBUFFER,null)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null)
    gl.deleteFramebuffer(framebuffer)
    gl.deleteRenderbuffer(color)
    if(!fence)gl.deleteBuffer(buffer)
  }
  if(!fence)return null
  try{
    gl.flush()
    const deadline=performance.now()+4000
    let status
    do{
      await new Promise(resolve=>setTimeout(resolve,16))
      status=gl.clientWaitSync(fence,0,0)
    }while(status===gl.TIMEOUT_EXPIRED&&performance.now()<deadline)
    if(status!==gl.ALREADY_SIGNALED&&status!==gl.CONDITION_SATISFIED)return null
    const pixels=new Uint8ClampedArray(width*height*4)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer)
    try{gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,pixels)}
    finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null)}
    canvas.getContext('2d').putImageData(new ImageData(pixels,width,height),0,0)
    return jpeg(canvas)
  }finally{
    gl.deleteSync(fence)
    gl.deleteBuffer(buffer)
  }
}
