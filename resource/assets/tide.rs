// Tide chart · Heights in metres above chart datum
use std::f64::consts::TAU;

#[derive(Clone, Copy, Debug)]
struct Station {
    name: &'static str,
    mean: f64,
    amplitude: f64,
}

impl Station {
    fn height(&self, hours: f64) -> f64 {
        let phase = TAU * hours / 12.42;
        self.mean + self.amplitude * phase.cos()
    }
}

fn main() {
    let harbour = Station {
        name: "North Point",
        mean: 2.8,
        amplitude: 1.7,
    };

    for hour in 0..24 {
        let level = harbour.height(hour as f64);
        println!("{}  {hour:02}:00  {level:.2} m", harbour.name);
    }
}
