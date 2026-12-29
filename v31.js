(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const mobile=/iP(hone|ad|od)|Android/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(mobile){
    document.body.classList.add('mobile-share');
    const share=document.querySelectorAll('.share-control');
    share.forEach(b=>b.textContent=b.textContent.includes('PDF')?'Compartir / Guardar PDF':'Compartir / Guardar imagen');
  }
  // PWA: preserve scope and existing identity, refresh SW on both applications.
  let installPrompt=null;
  const install=$('installApp');
  const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  if(!mobile&&!standalone()) install.hidden=false;
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;install.hidden=standalone();});
  window.addEventListener('appinstalled',()=>{installPrompt=null;install.hidden=true;});
  install.addEventListener('click',async()=>{
    if(installPrompt){
      try{await installPrompt.prompt();await installPrompt.userChoice;}catch(e){console.warn(e);}
      installPrompt=null;
    }else{
      alert('En Chrome: menú ⋮ → Guardar y compartir → Instalar página como aplicación. En Edge: menú ⋯ → Aplicaciones → Instalar este sitio como aplicación. Abre el enlace HTTPS publicado, no el archivo HTML local.');
    }
    install.hidden=standalone();
  });
  if('serviceWorker' in navigator && (location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
    window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(r=>r.update()).catch(console.warn));
  }

  // Momios live in the same Firestore document to retain existing per-app ACL.
  // No participant information is uploaded; only authorized admin publishes an image.
  const MAX_DOCUMENT=950000;
  const imgRE=/^data:image\/(?:jpeg|png|webp);base64,/;
  const dlg=$('momiosDialog'), preview=$('momiosPreview'), viewer=$('momiosViewer');
  let published=null,draft=null,admin=false,zoom=100,loadGeneration=0;
  const contest=()=>String(concursoInput.value||'');
  const setZoom=z=>{zoom=Math.min(300,Math.max(100,z));preview.style.width=zoom+'%';$('momiosScale').textContent=zoom+'%';};
  function validPublished(d,n){return !!(d && String(d.momiosContest)===String(n) && imgRE.test(d.momios||''));}
  function render(){
    const n=contest();
    $('momiosTitle').textContent='Momios'+(n?' · Concurso '+n:'');
    const local=admin&&draft&&draft.contest===n;
    const found=local||validPublished(published,n);
    if(found){
      const data=local?draft.image:published.momios;
      if(preview.getAttribute('src')!==data){preview.src=data;setZoom(100);}
      $('momiosInfo').textContent=local?'Vista previa · pendiente de publicar':'Imagen publicada del concurso '+n;
    }else{
      preview.removeAttribute('src');
      $('momiosInfo').textContent='Todavía no hay momios publicados para este concurso.';
    }
    viewer.hidden=!found;$('momiosTools').hidden=!found;
    $('momiosPublish').hidden=!(admin&&draft);
    $('momiosDraftStatus').textContent=draft?'Imagen preparada para el concurso '+draft.contest+'.': '';
  }
  $('momiosOpen').addEventListener('click',()=>{render();setZoom(100);dlg.showModal();});
  $('momiosClose').addEventListener('click',()=>dlg.close());
  $('momiosMinus').addEventListener('click',()=>setZoom(zoom-50));
  $('momiosPlus').addEventListener('click',()=>setZoom(zoom+50));
  $('momiosFit').addEventListener('click',()=>setZoom(100));
  $('momiosLoad').addEventListener('click',()=>{if(admin)$('momiosFile').click();});
  concursoInput.addEventListener('input',render);

  function fromFile(file){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);
    });
  }
  async function encode(data,maxBytes){
    if(!imgRE.test(data))throw Error('Usa una imagen JPG, PNG o WebP válida.');
    if(maxBytes<16000)throw Error('El boleto deja muy poco espacio para momios. Reduce el peso de la imagen del boleto o de los momios.');
    const im=new Image();im.src=data;await im.decode();
    const limit=Math.max(im.naturalWidth,im.naturalHeight);
    // Avoid loss from repeated re-encoding when the published file already fits.
    if(data.length<=maxBytes&&limit<=1800)return data;
    for(const side of [1800,1600,1400,1200,1000,850,700,600]){
      const k=Math.min(1,side/limit),canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(im.naturalWidth*k));canvas.height=Math.max(1,Math.round(im.naturalHeight*k));
      const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.imageSmoothingQuality='high';ctx.drawImage(im,0,0,canvas.width,canvas.height);
      for(const quality of [.94,.85,.74,.62,.50,.40]){
        const encoded=canvas.toDataURL('image/jpeg',quality);
        if(encoded.length<=maxBytes)return encoded;
      }
    }
    throw Error('La imagen de momios excede el espacio disponible. Prueba con una captura más compacta.');
  }
  $('momiosFile').addEventListener('change',async()=>{
    const f=$('momiosFile').files?.[0],n=contest(),generation=++loadGeneration;
    $('momiosFile').value='';
    if(!admin||!f)return;
    if(!/^\d{1,6}$/.test(n)){alert('Indica el número de concurso antes de cargar momios.');return;}
    if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>20*1024*1024){alert('Selecciona JPG, PNG o WebP de hasta 20 MB.');return;}
    try{
      const image=await encode(await fromFile(f),750000);
      if(generation!==loadGeneration||!admin)return;
      if(contest()!==n){alert('Cambió el concurso mientras se cargaba la imagen. Selecciona los momios nuevamente.');return;}
      draft={contest:n,image};render();dlg.showModal();
    }catch(e){alert(e.message||'No se pudo leer la imagen de momios.');}
  });
  $('momiosPublish').addEventListener('click',async()=>{
    if(!admin||!draft)return;
    if(typeof window.publishMomiosCloud!=='function'){alert('La nube todavía no está conectada.');return;}
    $('momiosPublish').disabled=true;
    try{
      await window.publishMomiosCloud(draft.contest);
    }catch(e){alert('No se pudieron publicar los momios: '+(e.message||e));}
    finally{$('momiosPublish').disabled=false;}
  });
  window.ProgolMomios={
    setAdmin(on){admin=!!on;document.body.classList.toggle('cloud-admin',admin);$('momiosAdmin').hidden=!admin;if(!admin){draft=null;++loadGeneration;}render();},
    setPublished(d){published=d||null;render();},
    async fields(n,ticket,previous){
      // New contest never inherits old momios. A draft matching it is included on ticket publication.
      const source=draft&&draft.contest===String(n)?draft.image:validPublished(previous,n)?previous.momios:null;
      if(!source)return {};
      return {momios:await encode(source,MAX_DOCUMENT - String(ticket).length - 3000),momiosContest:String(n)};
    },
    async draftFields(n,ticket){
      if(!admin||!draft||draft.contest!==String(n))throw Error('Selecciona la imagen de momios para este concurso.');
      return {momios:await encode(draft.image,MAX_DOCUMENT - String(ticket).length - 3000),momiosContest:String(n)};
    },
    complete(n){if(draft?.contest===String(n))draft=null;render();}
  };
  render();
})();
