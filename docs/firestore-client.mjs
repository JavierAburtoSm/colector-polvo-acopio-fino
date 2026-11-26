const sdk='https://www.gstatic.com/firebasejs/11.10.0/';

export async function connect(config,handlers) {
  const [{initializeApp},authSdk,dbSdk]=await Promise.all([
    import(sdk+'firebase-app.js'),import(sdk+'firebase-auth.js'),import(sdk+'firebase-firestore.js')
  ]);
  const app=initializeApp(config), auth=authSdk.getAuth(app), db=dbSdk.getFirestore(app);
  const {collection,doc,getDoc,getDocs,query,orderBy,limit,onSnapshot,runTransaction,serverTimestamp}=dbSdk;
  const ref=(type,id)=>doc(db,type,encodeURIComponent(id));
  const refs=[];
  const states=new Map();
  let attempt=0;
  authSdk.onAuthStateChanged(auth,async user=>{
    const request=++attempt;
    while(refs.length) refs.pop()();
    states.clear();
    if(!user){handlers.member(null);return;}
    try{
      const access=await getDoc(doc(db,'members',user.uid));
      if(request!==attempt) return;
      const role=access.data()?.role;
      if(!['terrain','office','owner'].includes(role)){
        handlers.denied('Cuenta autenticada · acceso al proyecto pendiente');
        return;
      }
      handlers.member({role,email:user.email});
      for(const type of ['field','requests']){
        refs.push(onSnapshot(collection(db,type),{includeMetadataChanges:true},snap=>{
          const rows={};
          snap.forEach(document=>{
            const row=document.data();
            rows[decodeURIComponent(document.id)]={...row,history:[]};
          });
          states.set(type,!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites);
          handlers.data(type,rows,states.size===2&&[...states.values()].every(Boolean));
        },()=>handlers.denied('Acceso al registro compartido interrumpido')));
      }
    }catch{if(request===attempt) handlers.denied('No se pudo verificar el acceso al proyecto');}
  });
  async function save(type,id,values,expected) {
    if(!navigator.onLine) throw new Error('Sin señal. Recupera la conexión y vuelve a guardar.');
    const target=ref(type,id);
    const audit=doc(collection(target,'history'));
    return runTransaction(db,async tx=>{
      const current=await tx.get(target);
      const revision=(current.data()?.revision||0)+1;
      if(revision!==expected+1) throw new Error('Otra persona actualizó esta pieza. Selecciónala de nuevo para revisar la última versión.');
      const data={...values,revision,author:auth.currentUser.email,updatedAt:serverTimestamp(),eventId:audit.id};
      tx.set(target,data);
      const event={...data};delete event.photo;
      tx.set(audit,event);
      return revision;
    });
  }
  return {
    login:(email,password)=>authSdk.signInWithEmailAndPassword(auth,email,password),
    reset:email=>authSdk.sendPasswordResetEmail(auth,email),
    logout:()=>authSdk.signOut(auth),
    saveField:(id,values,expected)=>save('field',id,values,expected),
    saveRequest:(id,values,expected)=>save('requests',id,values,expected),
    history:async id=>{
      const events=await getDocs(query(collection(ref('field',id),'history'),orderBy('revision','desc'),limit(50)));
      return events.docs.map(event=>({...event.data(),at:event.data().updatedAt?.toDate().toISOString()}));
    }
  };
}
