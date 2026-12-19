using System;
using System.IO;
class UpdateFixture {
    public static void Main(string[] args) {
        var file=System.Reflection.Assembly.GetExecutingAssembly().Location;
        File.WriteAllText(file+".log", Path.GetFileName(file)+" "+string.Join(" ",args));
    }
}
