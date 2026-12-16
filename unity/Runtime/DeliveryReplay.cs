using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace RoboLab.Delivery
{
    // Local project viewer. The experiment clock advances one command at a time.
    public sealed class DeliveryReplay : MonoBehaviour
    {
        [Serializable] public class World
        {
            public string name;
            public int start, parcel, dock;
            public int[] blocks;
        }
        [Serializable] public class Robot
        {
            public string name;
            public int suit, wheel, motor, sensor, power;
        }
        [Serializable] public class Run
        {
            public string actions, mode;
            public int cost, turns, collisions;
            public bool delivered;
        }
        [Serializable] public class Project
        {
            public string format;
            public Robot robot;
            public World world;
            public Run[] runs;
        }

        public TextAsset projectFile;
        public int runIndex;
        [Range(0.06f, 1f)] public float secondsPerCommand = 0.35f;
        public bool createCamera = true;
        private readonly List<Material> materials = new List<Material>();

        static Vector3 Position(int cell, float height)
        {
            return new Vector3(cell % 11 - 5, height, 4 - cell / 11);
        }

        Transform Box(string label, Vector3 pos, Vector3 scale, string hex)
        {
            var obj = GameObject.CreatePrimitive(PrimitiveType.Cube);
            obj.name = label;
            obj.transform.SetParent(transform, false);
            obj.transform.localPosition = pos;
            obj.transform.localScale = scale;
            Destroy(obj.GetComponent<Collider>());
            var material = obj.GetComponent<Renderer>().material;
            materials.Add(material);
            if (ColorUtility.TryParseHtmlString(hex, out Color color)) material.color = color;
            return obj.transform;
        }

        void OnDestroy()
        {
            foreach (var material in materials) Destroy(material);
        }

        static void Check(bool condition)
        {
            if (!condition) throw new FormatException("Invalid RoboLab delivery project or run");
        }

        // Validate the whole selected trajectory before instantiating the scene.
        public static List<int> Trace(Project p, int index)
        {
            Check(p != null && p.format == "robolab.delivery.v1" && p.world != null && p.robot != null);
            Check(p.runs != null && p.runs.Length <= 12 && index >= 0 && index < p.runs.Length);
            var w = p.world;
            var r = p.robot;
            var run = p.runs[index];
            Check(w.blocks != null && w.blocks.Length <= 96 && run != null && run.actions != null && run.actions.Length <= 256);
            Check(r.wheel >= 0 && r.wheel <= 2 && r.motor >= 0 && r.motor <= 2 && r.sensor >= 0 && r.sensor <= 2);
            Check(r.power >= 60 && r.power <= 100 && r.suit >= 0 && r.suit <= 5);
            var occupied = new HashSet<int>();
            foreach (int i in new[] { w.start, w.dock, w.parcel }) Check(i >= 0 && i < 99 && occupied.Add(i));
            foreach (int i in w.blocks) Check(i >= 0 && i < 99 && occupied.Add(i));
            var walls = new HashSet<int>(w.blocks);
            int cell = w.start, heading = 2, turns = 0, hits = 0, cost = 0;
            bool cargo = false, delivered = false;
            var trace = new List<int> { cell };
            foreach (char key in run.actions)
            {
                int d = "URDL".IndexOf(key);
                Check(d >= 0 && !delivered);
                int diff = Math.Abs(heading - d);
                turns += Math.Min(diff, 4 - diff);
                heading = d;
                int n = cell + new[] { -11, 1, 11, -1 }[d];
                if (n < 0 || n >= 99 || (d == 1 && cell % 11 == 10) || (d == 3 && cell % 11 == 0) || walls.Contains(n))
                {
                    cost += 15;
                    hits++;
                }
                else
                {
                    cell = n;
                    cost += new[] { 9, 11, 10 }[r.wheel] + r.sensor + (r.power + 19) / 20;
                }
                cargo |= cell == w.parcel;
                delivered = cargo && cell == w.dock;
                trace.Add(cell);
            }
            cost += turns * new[] { 3, 5, 2 }[r.motor];
            Check(delivered == run.delivered && cost == run.cost && hits == run.collisions && turns == run.turns);
            return trace;
        }

        IEnumerator Start()
        {
            Check(projectFile != null && projectFile.bytes.Length <= 65536);
            var p = JsonUtility.FromJson<Project>(projectFile.text);
            var trace = Trace(p, runIndex);
            var w = p.world;
            for (int i = 0; i < 99; ++i)
                Box("Tile", Position(i, -0.08f), new Vector3(.96f,.15f,.96f), i % 2 == 0 ? "#E4EEF7" : "#CCDCE8");
            foreach (int i in w.blocks) Box("Barrier", Position(i,.32f), new Vector3(.89f,.64f,.89f), "#399C6B");
            Box("Dock", Position(w.dock,.04f), new Vector3(.95f,.08f,.95f), "#11D7C0");
            var box = Box("Parcel", Position(w.parcel,.25f), Vector3.one * .48f, "#FFAB19");
            var colors = new[] { "#FCFCFC", "#4DEEC1", "#FF99B2", "#FFBF30", "#AD8AFF", "#485989" };
            var bot = Box(p.robot.name, Position(w.start,.34f), new Vector3(.71f,.57f,.71f), colors[p.robot.suit]);
            var face = Box("Face", Vector3.zero, Vector3.one, "#102039");
            face.SetParent(bot, false);
            face.localScale = new Vector3(.86f,.62f,.08f);
            face.localPosition = Vector3.forward * .5f;
            bot.localRotation = Quaternion.Euler(0,180,0);
            if (createCamera)
            {
                var cam = new GameObject("Delivery camera").AddComponent<Camera>();
                cam.transform.SetParent(transform, false);
                cam.transform.localPosition = new Vector3(0,13,-8);
                cam.transform.LookAt(transform.position);
                cam.orthographic = true;
                cam.orthographicSize = Mathf.Max(5.3f,6.1f / cam.aspect);
                cam.depth = 50;
                var lightSource = new GameObject("Delivery light").AddComponent<Light>();
                lightSource.transform.SetParent(transform, false);
                lightSource.type = LightType.Directional;
                lightSource.transform.localRotation = Quaternion.Euler(52,-26,0);
            }
            for (int i = 1; i < trace.Count; ++i)
            {
                var from = bot.localPosition;
                var to = Position(trace[i],.34f);
                int direction = "URDL".IndexOf(p.runs[runIndex].actions[i-1]);
                bot.localRotation = Quaternion.Euler(0,90*direction,0);
                float duration = Mathf.Max(.06f, secondsPerCommand);
                for (float t = 0; t < duration; t += Time.deltaTime)
                {
                    bot.localPosition = Vector3.Lerp(from,to,Mathf.SmoothStep(0,1,t/duration));
                    yield return null;
                }
                bot.localPosition = to;
                if (trace[i] == w.parcel)
                {
                    box.SetParent(bot,false);
                    box.localPosition = Vector3.up * .94f;
                }
            }
            Debug.Log("RoboLab replay cost " + p.runs[runIndex].cost);
        }
    }
}
