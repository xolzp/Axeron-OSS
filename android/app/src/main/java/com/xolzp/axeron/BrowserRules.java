package com.xolzp.axeron;

import java.net.*;
import java.util.*;

final class BrowserRules {
    static final String[] ENGINES={"DuckDuckGo","Google","Bing","Brave"};
    static final String[] SEARCH={"https://duckduckgo.com/?q=","https://www.google.com/search?q=",
        "https://www.bing.com/search?q=","https://search.brave.com/search?q="};
    // The LOW and STANDARD domain sets in native/src/policy.rs (desktop).
    static final Set<String> TRACKERS=new HashSet<>(Arrays.asList(
        "doubleclick.net","googlesyndication.com","google-analytics.com","googletagmanager.com",
        "adservice.google.com","connect.facebook.net","hotjar.com","clarity.ms","adnxs.com",
        "taboola.com","adsrvr.org","criteo.com","criteo.net","scorecardresearch.com",
        "quantserve.com","amazon-adsystem.com","pubmatic.com","rubiconproject.com",
        "ads-twitter.com","analytics.tiktok.com","pixel.wp.com","adform.net","bat.bing.com",
        "mc.yandex.ru","outbrain.com"));
    static boolean blocked(String host){
        if(host==null)return false;
        String h=host.toLowerCase(Locale.ROOT);
        if(h.endsWith("."))h=h.substring(0,h.length()-1);
        while(!TRACKERS.contains(h)){
            int n=h.indexOf('.');
            if(n<0)return false;
            h=h.substring(n+1);
        }
        return true;
    }
    static boolean web(String s){
        if(s==null||s.isEmpty()||s.indexOf('\\')>=0)return false;
        try{
            URI u=new URI(s);
            return ("https".equalsIgnoreCase(u.getScheme())||"http".equalsIgnoreCase(u.getScheme()))
                &&u.getHost()!=null&&u.getRawUserInfo()==null&&u.getPort()<=65535;
        }catch(Exception e){return false;}
    }
    static String resolve(String input,int engine){
        String text=input.trim();
        if(text.isEmpty())return null;
        boolean explicit=text.matches("(?is)^https?://.*");
        String candidate=explicit?text:"https://"+text;
        try{
            URI u=new URI(candidate);
            String host=u.getHost();
            if(host==null&&u.getRawAuthority()!=null&&u.getRawAuthority().matches("[\\p{L}\\p{M}0-9.-]+")){
                String a=u.getRawAuthority();
                candidate=candidate.replaceFirst(java.util.regex.Pattern.quote(a),IDN.toASCII(a,IDN.USE_STD3_ASCII_RULES));
                host=new URI(candidate).getHost();
            }
            if(web(candidate)&&(explicit||host.contains(".")||host.startsWith("[")||host.equals("localhost")))return candidate;
        }catch(Exception ignored){}
        if(explicit||text.matches("(?is)^[a-z][a-z0-9+.-]*:.*")||text.matches("^[^ /]+:[^ /]+@.*"))return null;
        try{return SEARCH[engine>=0&&engine<SEARCH.length?engine:0]+URLEncoder.encode(text,"UTF-8");}
        catch(Exception ignored){return null;}
    }
}
