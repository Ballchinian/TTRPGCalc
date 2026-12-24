interface RuleSource {
    title: string;
    year: number;
    designers?: string;
    authors: string;
}

export const RULE_SOURCES: readonly RuleSource[] = [
    {
        title: "Pathfinder Player Core", year: 2023,
        designers: "Logan Bonner, Jason Bulmahn, Stephen Radney-MacFarland, and Mark Seifter",
        authors: "Alexander Augunas, Kate Baker, Logan Bonner, Jason Bulmahn, Carlos Cabrera, Calder CaDavid, James Case, Eleanor Ferron, Steven Hammond, Joan Hong, Vanessa Hoskins, James Jacobs, Jenny Jarzabski, Erik Keith, Dustin Knight, Lyz Liddell, Luis Loza, Patchen Mortimer, Dennis Muldoon, Stephen Radney-MacFarland, Mikhail Rekun, David N. Ross, Michael Sayre, Mark Seifter, Kendra Leigh Speedling, Mark Thompson, Clark Valentine, Andrew White, Landon Winkler, and Linda Zayas-Palmer",
    },
    {
        title: "Pathfinder Player Core 2", year: 2024,
        authors: "Amirali Attar Olyaee, Alexander Augunas, Brian Bauman, Joshua Birdsong, Logan Bonner, Jason Bulmahn, James Case, Jessica Catalan, John Compton, Paris Crenshaw, Jesse Decker, Eleanor Ferron, Fabby Garza Marroquín, Steven Hammond, Sasha Laranoa Harving, Joan Hong, Nicolas Hornyak, Vanessa Hoskins, James Jacobs, Jason Keeley, Dustin Knight, Avi Kool, Lyz Liddell, Nicolas Logue, Luis Loza, Ron Lundeen, Patchen Mortimer, Stephen Radney-MacFarland, Jessica Redekop, Mikhail Rekun, Alex Riggs, David N. Ross, Michael Sayre, Mark Seifter, Owen K.C. Stephens, Jason Tondro, Clark Valentine, Andrew White, Landon Winkler, and Tonya Woldridge",
    },
    {
        title: "Pathfinder GM Core", year: 2023,
        designers: "Logan Bonner and Mark Seifter",
        authors: "Amirali Attar Olyaee, Logan Bonner, Creighton Broadhurst, Jason Bulmahn, James Case, Jesse Decker, Eleanor Ferron, Fabby Garza Marroquín, Jaym Gates, Matthew Goetz, James Jacobs, Brian R. James, Jenny Jarzabski, Dustin Knight, Jason LeMaitre, Lyz Liddell, Luis Loza, Ron Lundeen, Stephen Radney-MacFarland, David N. Ross, Michael Sayre, Mark Seifter, Owen K.C. Stephens, Amber Stewart, Clark Valentine, Landon Winkler, and Linda Zayas-Palmer",
    },
    {
        title: "Pathfinder Guns & Gears (Remastered)", year: 2025,
        authors: "Logan Bonner, Jessica Catalan, John Compton, Andrew D. Geels, Steven Hammond, Sen H.H.S., Brent Holtsberry, Jason Keeley, Dustin Knight, Luis Loza, Ron Lundeen, Chris Mastey, Liane Merciel, Jacob W. Michaels, Dave Nelson, Samantha Phelan, Mikhail Rekun, Stephen Radney-MacFarland, Sydney Meeker, Kendra Leigh Speedling, Michael Sayre, Mark Seifter, Andrew Stoeckle, Calliope Lee Taylor, Andrew White, and Scott D. Young",
    },
    {
        title: "Pathfinder Dark Archive (Remastered)", year: 2026,
        authors: "James Case, Mikhail Rekun, and Mark Seifter, with Rigby Bendele, Logan Bonner, Dan Cascone, Jessica Catalan, Banana Chan, Ivis K. Flanagan, Sen H.H.S., Kay Hashimoto, Patrick Hurley, Jason Keeley, Joshua Kim, Avi Kool, Daniel Kwan, Luis Loza, Ron Lundeen, Liane Merciel, Jacob W. Michaels, Andrew Mullen, Quinn Murphy, K. Tessa Newton, Patrick Renie, Ember Rose, Solomon St. John, Michael Sayre, Shay Snow, Kendra Leigh Speedling, Alex Speidel, Ruvaid Virk, Jabari Weathers, and Isis Wozniakowska",
    },
    {
        title: "Pathfinder Impossible Magic", year: 2026,
        authors: "Kate Baker, Minty Belmont, Rigby Bendele, Joshua Birdsong, Chris Bissette, Logan Bonner, James Case, Jessica Catalan, Katina Davis, Jesse Decker, Caryn DiMarco, Chris Eng, Ivis K. Flanagan, Leo Glass, Sen H.H.S., Joan Hong, Joshua Kim, Daniel Kwan, Luis Loza, Ron Lundeen, Derry Luttrell, Jonathan “Ryomasa” Mendoza, Jacob W. Michaels, Jaime Reyes Mondragon, Ianara Natividad, Kenneth Olson, Chesley Oxendine, Collette Quach, Stephen Radney-MacFarland, Mikhail Rekun, David N. Ross, Simone D. Sallé, Mark Seifter, Shay Snow, Kendra Leigh Speedling, Shu Qing Tan, Tan Shao Han, Mari Tokuda, Ruvaid Virk, Grady Wang, Andrew White, Landon Winkler, and Isis Wozniakowska",
    },
];
