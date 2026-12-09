// Keep evidence plus multipart fields comfortably below the hosting request limit.
window.prepareEvidencePhoto = async function(file) {
  if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type))
    throw new Error('Gunakan foto JPG, PNG, atau WEBP.');
  if (!file.size) throw new Error('Foto kosong. Pilih foto lain.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Foto terlalu besar. Pilih foto maksimal 25 MB.');
  const limit = 3 * 1024 * 1024;
  if (file.size <= limit) return file;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve,reject)=>{
      image.onload=resolve;
      image.onerror=()=>reject(new Error('Foto tidak dapat dibaca. Pilih foto JPG, PNG, atau WEBP lain.'));
      image.src=url;
    });
    const canvas=document.createElement('canvas');
    let scale=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight));
    for(let attempt=0;attempt<5;attempt++){
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const context=canvas.getContext('2d');
      if(!context)throw new Error('Browser tidak dapat memproses foto. Pilih foto di bawah 3 MB.');
      context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.86-attempt*0.08));
      if(blob && blob.size<=limit)return new File([blob],file.name.replace(/\.[^.]*$/,'')+'.jpg',{type:'image/jpeg',lastModified:file.lastModified});
      scale*=0.75;
    }
    throw new Error('Foto belum dapat diperkecil. Pilih foto lain di bawah 3 MB.');
  } finally { URL.revokeObjectURL(url); }
};
