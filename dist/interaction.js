(() => {
  /* En español el texto queda igual; en otros idiomas viene de locales/<idioma>.json (scripts). */
  const t=(text,values={})=>(window.portfolioText?.[text]??text).replace(/\{(\w+)\}/g,(match,name)=>values[name]??match);
  const home=document.documentElement.dataset.homePath||(document.documentElement.dataset.basePath||'')+'/';
  /* Cambiar de idioma conserva el perfil y la sección o el proyecto abierto. */
  document.querySelector('[data-language-link]')?.addEventListener('click',event=>{
    const link=event.currentTarget,hash=location.hash.replace(/^#(?:proyecto|project)\//,link.lang==='es'?'#proyecto/':'#project/');
    link.href=link.pathname+location.search+hash;
  });
  /* Sin una app de correo asociada, mailto no hace nada visible: además se copia la dirección y se avisa. */
  const mailLinks=document.querySelectorAll('a[href^="mailto:"]');
  if(mailLinks.length&&navigator.clipboard){
    const notice=document.createElement('p');
    notice.className='mail-notice';notice.setAttribute('role','status');
    document.body.append(notice);
    let noticeTimer;
    mailLinks.forEach(link=>link.addEventListener('click',async()=>{
      const address=link.getAttribute('href').slice(7).split('?')[0];
      try{await navigator.clipboard.writeText(address)}catch{return}
      notice.textContent=t('Email copiado: {email}',{email:address});
      notice.classList.add('is-visible');
      clearTimeout(noticeTimer);
      noticeTimer=setTimeout(()=>notice.classList.remove('is-visible'),4000);
    }));
  }
  /* Quien entró a un proyecto desde el mapa vuelve al mapa, en el lugar donde lo dejó. */
  try{
    const map=sessionStorage.getItem('mapa:url'),back=document.querySelector('.case-breadcrumb a,.development-back');
    if(map&&back&&document.referrer&&new URL(document.referrer).pathname===map.split('#')[0]){
      back.href=map;back.textContent=t('Volver al mapa');
      back.addEventListener('click',()=>sessionStorage.setItem('mapa:volver','1'));
    }
  }catch{/* sin sessionStorage queda el enlace al índice */}
  const header=document.querySelector('.site-header');
  const menuToggle=header?.querySelector('.menu-toggle');
  const primaryNav=header?.querySelector('#primary-navigation');
  if(header&&menuToggle&&primaryNav){
    const setMenuOpen=(open,restoreFocus=false)=>{
      header.classList.toggle('is-menu-open',open);
      menuToggle.setAttribute('aria-expanded',String(open));
      menuToggle.setAttribute('aria-label',t(open?'Cerrar menú':'Abrir menú'));
      if(!open&&restoreFocus)menuToggle.focus();
    };
    menuToggle.addEventListener('click',()=>setMenuOpen(menuToggle.getAttribute('aria-expanded')!=='true'));
    primaryNav.addEventListener('click',event=>{if(event.target.closest('a'))setMenuOpen(false)});
    document.addEventListener('click',event=>{if(!header.contains(event.target))setMenuOpen(false)});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&menuToggle.getAttribute('aria-expanded')==='true')setMenuOpen(false,true)});
  }
  const imageViewer=document.querySelector('#image-viewer');
  if(imageViewer){
    const image=imageViewer.querySelector('.image-viewer-image');
    const caption=imageViewer.querySelector('.image-viewer-caption');
    const closeButton=imageViewer.querySelector('.image-viewer-close');
    let imageTrigger=null;
    const viewerVideo=document.createElement('video');
    viewerVideo.className='image-viewer-image image-viewer-video';
    Object.assign(viewerVideo,{muted:true,loop:true,autoplay:true,playsInline:true,hidden:true});
    viewerVideo.setAttribute('disablepictureinpicture','');
    viewerVideo.setAttribute('disableremoteplayback','');
    image.after(viewerVideo);
    const closeImageViewer=()=>{if(imageViewer.open)imageViewer.close()};
    document.addEventListener('click',event=>{
      const trigger=event.target.closest('a[data-image-viewer-trigger], a.case-zoom, .development-image-gallery a');
      if(!trigger||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      const clip=trigger.hasAttribute('data-viewer-video')?trigger.querySelector('video'):null;
      const source=clip||trigger.querySelector('img');
      if(!source)return;
      event.preventDefault();
      imageTrigger=trigger;
      imageViewer.classList.toggle('is-rounded',!!trigger.closest('.is-rounded'));
      const label=clip?trigger.getAttribute('aria-label')?.replace(/^(?:Ampliar|Enlarge): /,''):source.alt;
      if(clip){
        image.hidden=true;
        viewerVideo.poster=clip.getAttribute('poster')||'';
        viewerVideo.src=trigger.href;
        viewerVideo.setAttribute('aria-label',label||'');
        viewerVideo.hidden=false;
        viewerVideo.play().catch(()=>{});
      }else{
        image.hidden=false;
        image.src=trigger.href||source.currentSrc||source.src;
        image.alt=source.alt||'';
      }
      caption.textContent=trigger.closest('figure')?.querySelector('figcaption')?.textContent||label||'';
      if(!imageViewer.open)imageViewer.showModal();
      closeButton.focus({preventScroll:true});
    });
    closeButton.addEventListener('click',closeImageViewer);
    imageViewer.addEventListener('click',event=>{if(event.target===imageViewer)closeImageViewer()});
    imageViewer.addEventListener('close',()=>{imageViewer.classList.remove('is-rounded');viewerVideo.pause();viewerVideo.removeAttribute('src');viewerVideo.load();viewerVideo.hidden=true;image.hidden=false;image.removeAttribute('src');image.alt='';caption.textContent='';imageTrigger?.focus({preventScroll:true});imageTrigger=null});
    imageViewer.addEventListener('cancel',event=>{event.preventDefault();closeImageViewer()});
  }
  const embedState=figure=>({
    muted:figure.dataset.embedMuted==='true'
  });
  const updateEmbedSound=(figure,muted)=>{
    figure.dataset.embedMuted=String(muted);
    const button=figure.experienceOverlay?.querySelector('[data-embed-sound]');
    if(button){
      button.setAttribute('aria-pressed',String(muted));
      button.textContent=t(muted?'Activar sonido':'Silenciar');
    }
  };
  const closeEmbed=figure=>{
    const overlay=figure.experienceOverlay;
    if(!overlay)return;
    figure.experienceOverlay=null;
    if(overlay.open)overlay.close();
    overlay.remove();
    document.documentElement.classList.remove('has-experience-overlay');
    figure.querySelector('[data-embed-start]')?.focus({preventScroll:true});
  };
  const startEmbed=figure=>{
    if(figure.experienceOverlay)return;
    const overlay=document.createElement('dialog');
    overlay.className='experience-overlay'+(figure.hasAttribute('data-embed-toolbar')?' has-toolbar':'');
    overlay.setAttribute('aria-label',figure.dataset.embedTitle);
    const bar=document.createElement('div');
    bar.className='experience-overlay-bar';
    if(figure.hasAttribute('data-embed-audio')){
      const sound=document.createElement('button');
      sound.type='button';
      sound.className='experience-overlay-sound';
      sound.setAttribute('data-embed-sound','');
      sound.disabled=true;
      bar.append(sound);
    }
    const closeButton=document.createElement('button');
    closeButton.type='button';
    closeButton.className='experience-overlay-close';
    closeButton.setAttribute('aria-label',t('Cerrar experiencia'));
    closeButton.textContent='×';
    bar.append(closeButton);
    const status=document.createElement('span');
    status.className='sr-only';
    status.setAttribute('aria-live','polite');
    status.setAttribute('data-embed-status','');
    const frame=document.createElement('iframe');
    const url=new URL(figure.dataset.embedSrc,location.href);
    url.searchParams.set('muted',embedState(figure).muted?'1':'0');
    frame.src=url.href;
    frame.setAttribute('aria-label',figure.dataset.embedTitle);
    frame.setAttribute('allow','autoplay; fullscreen; pointer-lock');
    frame.setAttribute('allowfullscreen','');
    frame.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
    frame.setAttribute('data-controlled-frame','');
    frame.addEventListener('load',()=>{
      const sound=overlay.querySelector('[data-embed-sound]');
      if(sound){
        sound.disabled=false;
        frame.contentWindow?.postMessage({type:'pericarion:set-muted',muted:embedState(figure).muted},location.origin);
      }
      if(figure.dataset.embedHint){
        try{
          frame.contentWindow.addEventListener('keydown',event=>{
            if(event.key==='Escape'&&!frame.contentDocument.pointerLockElement)closeEmbed(figure);
          });
        }catch{}
      }
      frame.focus();
    });
    let hint=null;
    if(figure.dataset.embedHint){
      hint=document.createElement('p');
      hint.className='experience-overlay-hint';
      hint.textContent=figure.dataset.embedHint;
    }
    overlay.append(...[frame,bar,hint,status].filter(Boolean));
    figure.experienceOverlay=overlay;
    updateEmbedSound(figure,embedState(figure).muted);
    closeButton.addEventListener('click',()=>closeEmbed(figure));
    overlay.addEventListener('close',()=>{if(figure.experienceOverlay===overlay)closeEmbed(figure)});
    document.body.append(overlay);
    document.documentElement.classList.add('has-experience-overlay');
    overlay.showModal();
    closeButton.focus();
    status.textContent=t('Experiencia abierta. Usá el botón Cerrar experiencia, arriba a la derecha, para salir.');
  };
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.data?.type!=='pericarion:state')return;
    const frame=[...document.querySelectorAll('[data-controlled-frame]')].find(frame=>frame.contentWindow===event.source);
    if(!frame)return;
    const figure=[...document.querySelectorAll('[data-interactive-embed]')].find(figure=>figure.experienceOverlay?.contains(frame));
    if(!figure)return;
    updateEmbedSound(figure,Boolean(event.data.muted));
    figure.experienceOverlay.querySelector('[data-embed-status]').textContent=t(event.data.muted?'Sonido silenciado.':'Sonido activado.');
  });
  document.addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const sound=event.target.closest('.experience-overlay [data-embed-sound]');
    if(sound){
      const figure=[...document.querySelectorAll('[data-interactive-embed]')].find(figure=>figure.experienceOverlay?.contains(sound));
      if(!figure||sound.disabled)return;
      event.preventDefault();
      const muted=!embedState(figure).muted;
      updateEmbedSound(figure,muted);
      figure.experienceOverlay.querySelector('[data-controlled-frame]')?.contentWindow?.postMessage({type:'pericarion:set-muted',muted},location.origin);
      return;
    }
    const start=event.target.closest('[data-embed-start]');
    const figure=start?.closest('[data-interactive-embed]');
    if(figure){event.preventDefault();startEmbed(figure)}
  });
  const viewer=document.querySelector('#project-viewer');
  if(!viewer||typeof viewer.showModal!=='function')return;
  const content=viewer.querySelector('[data-viewer-content]');
  const counter=viewer.querySelector('[data-viewer-index]');
  const templates=[...document.querySelectorAll('[data-project-template]')];
  const byRoute=new Map(templates.map(t=>[t.dataset.projectRoute,t]));
  const bySlug=new Map(templates.map(t=>[t.dataset.projectSlug,t]));
  const baseTitle=document.title;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion:reduce)');
  const originalScrollRestoration=history.scrollRestoration;
  let activeRoute='',returnFocus=null,returnScroll=0,closeTimer,changeTimer,coverTimer,leaving=false;
  const projectFromHash=()=>{
    const slug=location.hash.match(/^#(?:proyecto|project)\/(.+)/)?.[1];
    if(!slug)return null;
    try{return bySlug.get(decodeURIComponent(slug))}catch{return null}
  };
  const fill=template=>{
    viewer.style.cssText=template.dataset.projectTheme||'';
    content.replaceChildren(template.content.cloneNode(true));
    const filtered=document.querySelector('#project-filter')?.dataset.value;
    const searching=document.querySelector('#project-program')?.value.trim();
    if((filtered&&filtered!=='todos')||searching){
      const visible=[...document.querySelectorAll('.project-row')].filter(row=>!row.hidden);
      const position=visible.findIndex(row=>row.getAttribute('href')===template.dataset.projectRoute);
      if(position>=0){
        const next=visible[position+1],link=content.querySelector('.next-project');
        link.href=next?next.getAttribute('href'):home+'#proyectos';
        link.querySelector('.eyebrow').textContent=t(next?'Siguiente proyecto':'Fin de la selección');
        link.querySelector('span:last-child').textContent=next?next.querySelector('h3').textContent:t('Volver a proyectos');
        if(next)link.removeAttribute('data-close-project');else link.setAttribute('data-close-project','');
      }
    }
    const inSelection=window.portfolioSelection?.next(template.dataset.projectRoute),selectionLink=inSelection&&content.querySelector('.next-project');
    if(selectionLink){
      selectionLink.setAttribute('data-selection-next','');
      if(inSelection.end){selectionLink.href=home+'#seleccion';selectionLink.setAttribute('data-close-project','')}
      else{selectionLink.href=inSelection.href;selectionLink.removeAttribute('data-close-project')}
      selectionLink.querySelector('.eyebrow').textContent=t(inSelection.end?'Fin de la selección':'Siguiente en la selección');
      selectionLink.querySelector('span:last-child').textContent=inSelection.end?t('Volver a la selección'):inSelection.title;
    }
    counter.textContent=template.dataset.projectKind==='development'?t('En desarrollo / {n} de {total}',{n:String(Number(template.dataset.projectIndex)+1).padStart(2,'0'),total:template.dataset.projectCount}):t('Proyecto / {n} de {total}',{n:String(Number(template.dataset.projectIndex)+1).padStart(2,'0'),total:templates.filter(item=>item.dataset.projectKind!=='development').length});
    document.title=`${template.dataset.projectTitle} — Paco Sanchez`;
    viewer.scrollTop=0;
  };
  const show=template=>{
    clearTimeout(closeTimer);clearTimeout(coverTimer);
    coverTimer=setTimeout(()=>document.documentElement.classList.add('viewer-settled'),reducedMotion.matches?0:480);
    const wasOpen=viewer.open;
    const changed=activeRoute!==template.dataset.projectRoute;
    if(wasOpen&&!changed){viewer.classList.add('is-visible');return}
    clearTimeout(changeTimer);
    activeRoute=template.dataset.projectRoute;
    document.dispatchEvent(new CustomEvent('portfolio:reveal',{detail:{route:activeRoute}}));
    if(!wasOpen){
      history.scrollRestoration='manual';
      const state=history.state?.portfolioProject;
      returnScroll=state?.scrollY??Math.max(0,document.querySelector('#proyectos').getBoundingClientRect().top+window.scrollY-48);
      returnFocus=document.activeElement?.closest('.project-row, .development-project, [data-selection-item]')||document.querySelector(`.project-row[href="${activeRoute}"], .development-project[href="${activeRoute}"]`);
      fill(template);
      content.classList.remove('is-changing');
      // The panel takes the strip of the page's scrollbar; the page behind keeps its width.
      document.documentElement.style.setProperty('--page-gutter',`${innerWidth-document.documentElement.clientWidth}px`);
      document.documentElement.classList.add('viewer-open');
      viewer.showModal();
      viewer.querySelector('[data-close-project]').focus({preventScroll:true});
      viewer.scrollTop=0;
      viewer.getBoundingClientRect();
    }else if(changed){
      content.classList.add('is-changing');
      changeTimer=setTimeout(()=>{
        fill(template);content.classList.remove('is-changing');
        content.querySelector('#viewer-title').focus({preventScroll:true});
      },reducedMotion.matches?0:140);
    }
    viewer.classList.add('is-visible');
  };
  const hide=()=>{
    if(!viewer.open)return;
    clearTimeout(changeTimer);clearTimeout(closeTimer);clearTimeout(coverTimer);
    document.documentElement.classList.remove('viewer-settled');
    activeRoute='';
    for(const frame of content.querySelectorAll('[data-controlled-frame]'))frame.src='about:blank';
    viewer.classList.remove('is-visible');
    document.title=baseTitle;
    closeTimer=setTimeout(()=>{
      viewer.close();
      viewer.removeAttribute('style');
      document.documentElement.classList.remove('viewer-open');
      content.replaceChildren();content.classList.remove('is-changing');activeRoute='';
      returnFocus?.focus({preventScroll:true});
      window.scrollTo({top:returnScroll,behavior:'instant'});
      history.scrollRestoration=originalScrollRestoration;
    },reducedMotion.matches?0:480);
  };
  const sync=()=>{leaving=false;const project=projectFromHash();project?show(project):hide()};
  const open=template=>{
    history.scrollRestoration='manual';
    const previous=history.state?.portfolioProject;
    const state=viewer.open&&previous?{...previous,depth:previous.depth+1}:{baseUrl:location.pathname+location.search+location.hash,depth:1,scrollY:window.scrollY};
    if(/#(?:proyecto|project)\//.test(state.baseUrl))state.baseUrl=location.pathname+location.search+'#proyectos';
    history.pushState({...history.state,portfolioProject:state},'',`#${document.documentElement.lang==='es'?'proyecto':'project'}/${encodeURIComponent(template.dataset.projectSlug)}`);
    show(template);
  };
  const close=()=>{
    if(leaving||!viewer.open)return;
    const state=history.state?.portfolioProject;
    if(state?.depth>0){leaving=true;history.go(-state.depth)}
    else{history.replaceState(history.state,'',location.pathname+location.search+'#proyectos');hide()}
  };
  document.addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const row=event.target.closest('.project-row, .development-project, [data-selection-item]');
    const next=event.target.closest('#project-viewer .next-project');
    const template=byRoute.get((row||next)?.getAttribute('href'));
    if(template){event.preventDefault();open(template)}
  });
  viewer.addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const stageLink=event.target.closest('.development-stage-nav a');
    if(stageLink){
      const target=content.querySelector(stageLink.getAttribute('href'));
      if(target){event.preventDefault();target.scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth',block:'start'});}
      return;
    }
    if(event.target.closest('[data-close-project]')){event.preventDefault();close()}
    else if(event.target===viewer&&event.clientX<viewer.getBoundingClientRect().left)close();
  });
  viewer.addEventListener('cancel',event=>{event.preventDefault();close()});
  window.addEventListener('popstate',sync);
  window.addEventListener('hashchange',sync);
  sync();
})();

/* Ambient loops (video.case-ambient) behave like GIFs: they play while visible, pause off screen and stay still with reduced motion. */
(()=>{
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const play=video=>{if(!reduce.matches)video.play().catch(()=>{})};
  const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>entries.forEach(entry=>entry.isIntersecting?play(entry.target):entry.target.pause()),{rootMargin:'200px'}):null;
  const seen=new WeakSet();
  const scan=root=>{
    const videos=root.matches?.('video.case-ambient')?[root]:[...(root.querySelectorAll?.('video.case-ambient')||[])];
    for(const video of videos){
      if(seen.has(video))continue;
      seen.add(video);video.muted=true;
      if(reduce.matches){video.removeAttribute('autoplay');video.pause()}
      observer?observer.observe(video):play(video);
    }
  };
  scan(document);
  new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1)scan(node)}))).observe(document.documentElement,{childList:true,subtree:true});
  reduce.addEventListener?.('change',()=>document.querySelectorAll('video.case-ambient').forEach(video=>reduce.matches?video.pause():play(video)));
})();
