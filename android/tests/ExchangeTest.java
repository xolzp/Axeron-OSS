package com.xolzp.axeron;

import java.net.*;
import java.util.Base64;
import java.io.IOException;

public class ExchangeTest {
    public static void main(String[] args)throws Exception{
        for(String invalid:new String[]{"wrong","127.0.0.1:5000/AAAAAAAAAAAAAAAAAAAAAA","8.8.8.8:5000/AAAAAAAAAAAAAAAAAAAAAA"}){
            try{Nearby.exchange(invalid,"{}");throw new AssertionError("bad code");}catch(IOException ok){}
        }
        String code=new java.io.BufferedReader(new java.io.InputStreamReader(System.in)).readLine();
        String[] fields=code.split("[:/]");
        String reply=Nearby.transfer(InetAddress.getByName("127.0.0.1"),Integer.parseInt(fields[1]),
            Base64.getUrlDecoder().decode(fields[2]),"{\"marks\":[\"https://mobile.example/\"],\"tabs\":[\"https://tab.example/\"]}");
        if(!reply.contains("https://windows.example/"))throw new AssertionError("Wrong reply");
        System.out.println("Java received Windows bookmarks");
    }
}
