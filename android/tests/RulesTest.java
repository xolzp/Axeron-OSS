package com.xolzp.axeron;
import java.util.Objects;

public class RulesTest {
    static int n;
    static void same(Object got,Object want){
        if(!Objects.equals(got,want))throw new AssertionError(got+" != "+want);
        n++;
    }
    public static void main(String[] args){
        if(args.length>0)same(BrowserRules.NATIVE,true);
        same(BrowserRules.resolve(" example.org/a?q=7 ",0),"https://example.org/a?q=7");
        same(BrowserRules.resolve("HTTP://example.org/",0),"HTTP://example.org/");
        same(BrowserRules.resolve("localhost:9000",0),"https://localhost:9000");
        same(BrowserRules.resolve("127.0.0.1:9000",0),"https://127.0.0.1:9000");
        same(BrowserRules.resolve("javascript:alert(1)",0),null);
        same(BrowserRules.resolve("file:///sdcard/secret",1),null);
        same(BrowserRules.resolve("content://local",2),null);
        same(BrowserRules.resolve("https://user:password@example.org",0),null);
        same(BrowserRules.resolve("https://",0),null);
        same(BrowserRules.resolve("київ.ua",0).startsWith("https://xn--"),true);
        same(BrowserRules.resolve("hello world",0),"https://duckduckgo.com/?q=hello+world");
        same(BrowserRules.resolve("а б",1),"https://www.google.com/search?q=%D0%B0+%D0%B1");
        same(BrowserRules.resolve("a & b",2),"https://www.bing.com/search?q=a+%26+b");
        same(BrowserRules.resolve("axeron",3),"https://search.brave.com/search?q=axeron");
        for(String url:new String[]{"https://ok.example/a/b?q=3&v=4","http://A-B.example/","https://localhost:8443/test"})
            same(BrowserRules.web(url),true);
        for(String url:new String[]{"https://bad-.example/","https://a..org/", "https://a.example:65536/", "https://example.org/%zz", "https://user:pass@abc.org/", "https://bad.org/path space"})
            same(BrowserRules.web(url),false);
        same(BrowserRules.resolve("user:p@host.test",0),null);
        same(BrowserRules.resolve("File+custom:path",0),null);
        same(BrowserRules.web("intent://test"),false);
        same(BrowserRules.web("https://good.org\\@bad.org"),false);
        same(BrowserRules.blocked("ads.DOUBLECLICK.NET."),true);
        same(BrowserRules.blocked("notdoubleclick.net"),false);
        same(BrowserRules.blocked("doubleclick.net.example.org"),false);
        same(BrowserRules.blocked(null),false);
        same(BrowserRules.TRACKERS.size(),25);
        for(String host:BrowserRules.TRACKERS)same(BrowserRules.blocked("cdn."+host),true);
        System.out.println(n+" checks passed");
    }
}
