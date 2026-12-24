import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
const AuthContext=createContext<{user:User|null;ready:boolean}>({user:null,ready:false});
export const useAuthStatus=()=>useContext(AuthContext);
export function AuthStatus({children}:{children:ReactNode}){
 const [user,setUser]=useState<User|null>(null);const [ready,setReady]=useState(false);const router=useRouter();const queryClient=useQueryClient();
 useEffect(()=>{
  let live=true;supabase.auth.getUser().then(({data})=>{if(live){setUser(data.user);setReady(true);}});
  const {data}=supabase.auth.onAuthStateChange((event,session)=>{
   if(event!=="SIGNED_IN" && event!=="SIGNED_OUT" && event!=="USER_UPDATED")return;
   setUser(session?.user??null);setReady(true);
   if(event==="SIGNED_OUT"){queryClient.cancelQueries();queryClient.clear();}
   else queryClient.invalidateQueries();
   router.invalidate();
  });return ()=>{live=false;data.subscription.unsubscribe();};
 },[queryClient,router]);
 return <AuthContext.Provider value={{user,ready}}>{children}</AuthContext.Provider>;
}
