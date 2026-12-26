package com.xolzp.axeron;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** A single, explicit LAN exchange with the desktop app. */
final class Nearby {
    private static final int MAX=1024*1024;
    private static Cipher cipher(int mode,byte[] key,byte[] nonce,String direction) throws Exception {
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
        c.init(mode,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,nonce));
        c.updateAAD(("axeron-1/"+direction).getBytes(StandardCharsets.US_ASCII));
        return c;
    }

    static String exchange(String token,String payload) throws Exception {
        String[] fields=parse(token);
        return transfer(InetAddress.getByName(fields[0]),Integer.parseInt(fields[1]),Base64.getUrlDecoder().decode(fields[2]),payload);
    }

    static String[] parse(String token) throws IOException {
        String[] fields=token.trim().split("[:/]",-1);
        if(fields.length!=3||!fields[0].matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")||
            !fields[1].matches("[0-9]{1,5}")||!fields[2].matches("[a-zA-Z0-9_-]{22}"))
            throw new IOException("Code");
        String[] parts=fields[0].split("\\.");
        byte[] ip=new byte[4];
        for(int i=0;i<4;i++){
            int value=Integer.parseInt(parts[i]);
            if(value>255)throw new IOException("IP");
            ip[i]=(byte)value;
        }
        InetAddress host=InetAddress.getByAddress(ip);
        int port=Integer.parseInt(fields[1]);
        if(!host.isSiteLocalAddress()||port<1024||port>65535)throw new IOException("LAN address");
        if(!token.trim().equals(host.getHostAddress()+":"+port+"/"+fields[2]))throw new IOException("Format");
        return fields;
    }

    static String transfer(InetAddress host,int port,byte[] key,String payload) throws Exception {
        byte[] plain=payload.getBytes(StandardCharsets.UTF_8);
        if(plain.length+28>MAX)throw new IOException("Size");
        byte[] iv=new byte[12];new SecureRandom().nextBytes(iv);
        byte[] encrypted=cipher(Cipher.ENCRYPT_MODE,key,iv,"android").doFinal(plain);
        try(Socket socket=new Socket()){
            socket.connect(new InetSocketAddress(host,port),5000);
            socket.setSoTimeout(10000);
            OutputStream stream=socket.getOutputStream();
            stream.write(iv);stream.write(encrypted);stream.flush();socket.shutdownOutput();
            InputStream in=socket.getInputStream();
            ByteArrayOutputStream result=new ByteArrayOutputStream();
            byte[] buf=new byte[8192];int n;
            while((n=in.read(buf))!=-1){
                if(result.size()+n>MAX)throw new IOException("Size");
                result.write(buf,0,n);
            }
            byte[] data=result.toByteArray();
            if(data.length<29)throw new IOException("Incomplete");
            Cipher reply=cipher(Cipher.DECRYPT_MODE,key,Arrays.copyOf(data,12),"windows");
            return new String(reply.doFinal(data,12,data.length-12),StandardCharsets.UTF_8);
        }finally{Arrays.fill(key,(byte)0);}
    }
}
